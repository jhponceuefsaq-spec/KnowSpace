/* ==========================================================================
   KnowSpace — Main Application Controller (V2 Full Studio Integration)
   ========================================================================== */

(function () {
  "use strict";

  const { escapeHtml, renderMarkdown, extractFlashcardsFromMarkdown, stripMarkdown, readingStats } = window.KnowMarkdown;
  const { COVER_GRADIENTS, createSeedData } = window.KnowSeed;
  const Storage = window.KnowStorage;
  const AI = window.KnowAI;
  const Extras = window.KnowStudyExtras;
  const Studio = window.KnowStudioFormats;

  const ENTITY_COLORS = [
    "#5b4cff", "#10b981", "#f59e0b", "#ec4899",
    "#06b6d4", "#8b5cf6", "#ef4444", "#3b82f6",
  ];

  // ---------- Application State ----------
  let data = Storage.loadData();
  const ui = {
    view: "feed", // 'feed' | 'favorites' | 'create' | 'study'
    studyTab: "path", // 'path' | 'quizzes' | 'games' | 'audio' | 'flashcards' | 'pomodoro'
    search: "",
    subjectFilter: "all",
    folderFilter: null,
    attachmentsOnly: false,
    sortBy: "updated-desc",
    layout: "grid",
    readingNoteId: null,
    // Note editor temporary state
    editorCoverColor: "violet",
    editorAttachments: [],
    editorCoverAttachmentId: null,
    pendingVisionAtt: null, // { id, name } auto-runs right after user saves Gemini API Key
    // Quick entity modal callback
    quickEntityColor: ENTITY_COLORS[0],
    quickEntityOnCreated: null,
    // Flashcards player state
    fcDeckId: null,
    fcQueue: [],
    fcIndex: 0,
    fcFlipped: false,
    fcOnlyReview: false,
    // Quiz player state
    quizId: null,
    quizIndex: 0,
    quizScore: 0,
    quizAnswers: [],
    // Cache for loaded file data URLs
    fileUrlCache: new Map(),
  };

  // Pomodoro state
  const pomo = {
    mode: "focus",
    durations: { focus: 25 * 60, short: 5 * 60, long: 15 * 60 },
    remaining: 25 * 60,
    running: false,
    intervalId: null,
  };

  // ---------- Utility Helpers ----------
  const $ = (id) => document.getElementById(id);
  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  function persist() {
    Storage.saveData(data);
    updateSidebarBadges();
  }

  function formatDate(ts) {
    if (!ts) return "";
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Ahora";
    if (mins < 60) return `Hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `Hace ${days} d`;
    return new Date(ts).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 KB";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getSubject(id) {
    return data.subjects.find((s) => s.id === id) || { id: "", name: "General", color: "#5b4cff" };
  }

  function getFolder(id) {
    return data.folders.find((f) => f.id === id) || null;
  }

  function getGradient(colorId) {
    return COVER_GRADIENTS.find((g) => g.id === colorId) || COVER_GRADIENTS[0];
  }

  function toast(message, icon = "✨") {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
    $("toastContainer").appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.2s";
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function openModal(id) {
    $(id).classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeModal(id) {
    $(id).classList.add("hidden");
    const anyOpen = document.querySelector(".modal-overlay:not(.hidden)");
    if (!anyOpen) document.body.style.overflow = "";
  }

  async function resolveFileUrl(fileId) {
    if (!fileId) return null;
    if (ui.fileUrlCache.has(fileId)) return ui.fileUrlCache.get(fileId);
    const url = await Storage.getFileData(fileId);
    if (url) ui.fileUrlCache.set(fileId, url);
    return url;
  }

  // ---------- Theme & AI Status ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const icon = $("themeToggleIcon");
    if (icon) icon.textContent = theme === "dark" ? "☀️" : "🌙";
    Storage.saveTheme(theme);
  }

  function updateAiStatusBadge() {
    const hasKey = Boolean(AI.getApiKey());
    const el = $("aiStatusShort");
    if (el) el.textContent = hasKey ? "IA Pro" : "IA";

    const banner = $("uploadGeminiBanner");
    if (banner) {
      if (hasKey) {
        banner.className = "vision-status-banner connected";
        banner.innerHTML = `
          <span>✅ <strong>Gemini Vision activo (${escapeHtml(AI.getActiveModelName())})</strong> — Tus imágenes se transcriben con IA de alta precisión.</span>
          <button type="button" class="btn btn-ghost btn-sm" id="bannerConfigGeminiBtn">⚙️ Cambiar modelo</button>
        `;
      } else {
        banner.className = "vision-status-banner needs-key";
        banner.innerHTML = `
          <span>⚠️ <strong>Gemini Vision aún no está conectado.</strong> Conecta tu API Key gratuita de Google AI Studio para transcribir fotos y letra a mano con precisión.</span>
          <button type="button" class="btn btn-primary btn-sm" id="bannerConfigGeminiBtn">🔑 Conectar Gemini Vision</button>
        `;
      }
      $("bannerConfigGeminiBtn")?.addEventListener("click", () => $("aiSettingsModalBtn").click());
    }
  }

  // ---------- Navigation ----------
  function navigate(targetView, opts = {}) {
    if (Extras) {
      Extras.stopActiveGameTimers();
      if (targetView !== "study" || (opts.studyTab && opts.studyTab !== "audio")) {
        Extras.stopSpeech();
      }
    }
    if (Studio) Studio.stopVideoPlayback();

    ui.view = targetView;
    if (opts.studyTab) ui.studyTab = opts.studyTab;

    $("sidebar").classList.remove("open");

    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const sectionId = targetView === "favorites" ? "view-feed" : `view-${targetView}`;
    const targetEl = $(sectionId);
    if (targetEl) targetEl.classList.add("active");

    document.querySelectorAll(".nav-item, .mob-nav-btn").forEach((btn) => {
      const nav = btn.dataset.nav;
      const tab = btn.dataset.studyTab;
      const isMatch =
        (nav === targetView && (!tab || tab === ui.studyTab)) ||
        (targetView === "study" && nav === "study" && tab === ui.studyTab);
      btn.classList.toggle("active", isMatch);
    });

    if (targetView === "feed" || targetView === "favorites") {
      renderFeedView();
    } else if (targetView === "create") {
      if (!opts.keepEditorState) resetNoteEditor();
    } else if (targetView === "study") {
      switchStudyTab(ui.studyTab, opts.noteId || null);
    } else if (targetView === "chat") {
      Extras.renderChatView(opts.noteId !== undefined ? opts.noteId : null);
    }

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateSidebarBadges() {
    $("navNotesCount").textContent = data.notes.length;
    $("navFavCount").textContent = data.notes.filter((n) => n.favorite).length;
    $("navDecksCount").textContent = data.decks.length;
    $("navQuizzesCount").textContent = data.quizzes.length;
    renderSidebarFolders();
  }

  function renderSidebarFolders() {
    const container = $("sidebarFolders");
    if (!data.folders.length) {
      container.innerHTML = '<p class="muted-xs" style="padding: 6px 10px;">Sin carpetas aún</p>';
      return;
    }
    container.innerHTML = data.folders
      .map((f) => {
        const count = data.notes.filter((n) => n.folderId === f.id).length;
        const active = ui.folderFilter === f.id && (ui.view === "feed" || ui.view === "favorites") ? "active" : "";
        return `
          <button class="folder-item ${active}" data-folder-id="${escapeHtml(f.id)}">
            <span>${escapeHtml(f.icon || "📁")}</span>
            <span>${escapeHtml(f.name)}</span>
            <span class="folder-count">${count}</span>
          </button>
        `;
      })
      .join("");

    container.querySelectorAll(".folder-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fid = btn.dataset.folderId;
        ui.folderFilter = ui.folderFilter === fid ? null : fid;
        if (ui.view !== "feed" && ui.view !== "favorites") {
          navigate("feed");
        } else {
          renderFeedView();
          renderSidebarFolders();
          $("sidebar").classList.remove("open");
        }
      });
    });
  }

  // ========================================================================
  // VIEW 1: FEED, SEARCH & NOTE READER
  // ========================================================================

  function renderHeroStats() {
    const totalCards = data.decks.reduce((acc, d) => acc + d.cards.length, 0);
    const masteredCards = data.decks.reduce((acc, d) => acc + d.cards.filter((c) => c.mastered).length, 0);
    const xp = data.stats?.totalXp || 0;
    $("heroStats").innerHTML = `
      <div class="stat-pill">
        <span class="stat-pill-icon">📚</span>
        <div>
          <div class="stat-pill-val">${data.notes.length}</div>
          <div class="stat-pill-lbl">Apuntes</div>
        </div>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-icon">⚡</span>
        <div>
          <div class="stat-pill-val">${xp} XP</div>
          <div class="stat-pill-lbl">Progreso</div>
        </div>
      </div>
      <div class="stat-pill">
        <span class="stat-pill-icon">🃏</span>
        <div>
          <div class="stat-pill-val">${masteredCards}/${totalCards}</div>
          <div class="stat-pill-lbl">Dominadas</div>
        </div>
      </div>
    `;
  }

  function renderSubjectChips() {
    const baseNotes = ui.view === "favorites" ? data.notes.filter((n) => n.favorite) : data.notes;
    const allChip = `
      <button class="chip ${ui.subjectFilter === "all" ? "active" : ""}" data-subject="all">
        <span>Todas</span>
        <span class="chip-count">${baseNotes.length}</span>
      </button>
    `;
    const subjectChipsHtml = data.subjects
      .map((s) => {
        const count = baseNotes.filter((n) => n.subjectId === s.id).length;
        return `
          <button class="chip ${ui.subjectFilter === s.id ? "active" : ""}" data-subject="${escapeHtml(s.id)}">
            <span class="chip-dot" style="background:${escapeHtml(s.color)}"></span>
            <span>${escapeHtml(s.name)}</span>
            <span class="chip-count">${count}</span>
          </button>
        `;
      })
      .join("");

    $("subjectChips").innerHTML = allChip + subjectChipsHtml;
    $("subjectChips").querySelectorAll(".chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        ui.subjectFilter = chip.dataset.subject;
        renderFeedView();
      });
    });
  }

  function getFilteredNotes() {
    const q = ui.search.trim().toLowerCase();
    let list = data.notes.slice();

    if (ui.view === "favorites") list = list.filter((n) => n.favorite);
    if (ui.subjectFilter !== "all") list = list.filter((n) => n.subjectId === ui.subjectFilter);
    if (ui.folderFilter) list = list.filter((n) => n.folderId === ui.folderFilter);
    if (ui.attachmentsOnly) list = list.filter((n) => Array.isArray(n.attachments) && n.attachments.length > 0);

    if (q) {
      list = list.filter((n) => {
        const subj = getSubject(n.subjectId).name.toLowerCase();
        const folder = (getFolder(n.folderId)?.name || "").toLowerCase();
        const tags = (n.tags || []).join(" ").toLowerCase();
        return (
          n.title.toLowerCase().includes(q) ||
          (n.summary || "").toLowerCase().includes(q) ||
          (n.content || "").toLowerCase().includes(q) ||
          subj.includes(q) ||
          folder.includes(q) ||
          tags.includes(q)
        );
      });
    }

    list.sort((a, b) => {
      if (ui.sortBy === "title-asc") return a.title.localeCompare(b.title, "es");
      if (ui.sortBy === "length-desc") return (b.content || "").length - (a.content || "").length;
      if (ui.sortBy === "fav-first") {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    return list;
  }

  function renderFeedView() {
    const isFav = ui.view === "favorites";
    $("feedHeading").textContent = isFav ? "Tus apuntes favoritos" : "Tu biblioteca de apuntes";
    $("feedSubheading").textContent = isFav
      ? "Acceso rápido a los resúmenes que marcaste como importantes."
      : "Explora, filtra y convierte tus apuntes en caminos, quizzes, juegos y audios.";

    renderHeroStats();
    renderSubjectChips();

    const activeFolder = getFolder(ui.folderFilter);
    if (activeFolder) {
      $("activeFolderBadge").classList.remove("hidden");
      $("activeFolderName").textContent = `${activeFolder.icon || "📁"} ${activeFolder.name}`;
    } else {
      $("activeFolderBadge").classList.add("hidden");
    }

    const notes = getFilteredNotes();
    $("resultsCount").textContent = `${notes.length} ${notes.length === 1 ? "apunte" : "apuntes"}`;

    const grid = $("notesGrid");
    grid.classList.toggle("layout-list", ui.layout === "list");

    if (!notes.length) {
      grid.innerHTML = "";
      $("notesEmptyState").classList.remove("hidden");
      $("emptyStateTitle").textContent = isFav && !ui.search
        ? "Todavía no tienes favoritos"
        : "No se encontraron apuntes";
      $("emptyStateDesc").textContent = isFav && !ui.search
        ? "Marca con una estrella ★ tus mejores resúmenes para tenerlos siempre a mano."
        : "Prueba ajustando tu búsqueda o crea un nuevo apunte.";
      return;
    }

    $("notesEmptyState").classList.add("hidden");

    grid.innerHTML = notes
      .map((note) => {
        const subj = getSubject(note.subjectId);
        const grad = getGradient(note.coverColor);
        const stats = readingStats(note.content);
        const excerpt = note.summary?.trim() || stripMarkdown(note.content).slice(0, 125) || "Apunte con archivos adjuntos.";
        const attCount = (note.attachments || []).length;
        const linkedPath = (data.paths || []).find((p) => p.noteId === note.id);
        const pathMastered = linkedPath && linkedPath.steps.every((s) => s.completed);
        const tagsHtml = (note.tags || [])
          .slice(0, 3)
          .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
          .join("");

        return `
          <article class="note-card" data-note-id="${escapeHtml(note.id)}">
            <div class="note-cover" data-cover-att="${escapeHtml(note.coverAttachmentId || "")}" style="background: ${grad.value}">
              <span class="subject-pill">
                <span class="chip-dot" style="background:${escapeHtml(subj.color)}"></span>
                ${escapeHtml(subj.name)}
              </span>
              <button class="fav-card-btn ${note.favorite ? "is-fav" : ""}" data-fav-id="${escapeHtml(note.id)}" title="${note.favorite ? "Quitar favorito" : "Guardar en favoritos"}">
                ${note.favorite ? "★" : "☆"}
              </button>
            </div>
            <div class="note-body">
              <h3 class="note-title">${escapeHtml(note.title)}</h3>
              <p class="note-excerpt">${escapeHtml(excerpt)}</p>
              ${tagsHtml ? `<div class="note-tags">${tagsHtml}</div>` : ""}
              <div class="note-footer">
                <div class="note-badges">
                  <span class="meta-badge">⏱ ${stats.mins} min</span>
                  ${attCount ? `<span class="meta-badge">📎 ${attCount}</span>` : ""}
                  ${pathMastered ? `<span class="meta-badge" style="color:var(--success);">🏆 Dominado</span>` : ""}
                </div>
                <span>${formatDate(note.updatedAt)}</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll(".note-cover[data-cover-att]").forEach(async (coverEl) => {
      const attId = coverEl.dataset.coverAtt;
      if (!attId) return;
      const url = await resolveFileUrl(attId);
      if (url) {
        coverEl.style.backgroundImage = `url("${url}")`;
        coverEl.classList.add("has-image");
      }
    });

    grid.querySelectorAll(".note-card").forEach((card) => {
      card.addEventListener("click", (e) => {
        const favBtn = e.target.closest(".fav-card-btn");
        if (favBtn) {
          e.stopPropagation();
          toggleFavorite(favBtn.dataset.favId);
          return;
        }
        openNoteReader(card.dataset.noteId);
      });
    });
  }

  function toggleFavorite(noteId) {
    const note = data.notes.find((n) => n.id === noteId);
    if (!note) return;
    note.favorite = !note.favorite;
    persist();
    renderFeedView();
    if (ui.readingNoteId === noteId) {
      $("readerFavBtn").textContent = note.favorite ? "★" : "☆";
      $("readerFavBtn").style.color = note.favorite ? "#f59e0b" : "";
    }
    toast(note.favorite ? "Añadido a favoritos" : "Quitado de favoritos", note.favorite ? "⭐" : "✓");
  }

  async function openNoteReader(noteId) {
    const note = data.notes.find((n) => n.id === noteId);
    if (!note) return;
    ui.readingNoteId = noteId;

    const subj = getSubject(note.subjectId);
    const folder = getFolder(note.folderId);
    const grad = getGradient(note.coverColor);
    const stats = readingStats(note.content);

    $("readerCoverBar").style.background = grad.value;
    $("readerSubjectPill").innerHTML = `<span class="chip-dot" style="background:${escapeHtml(subj.color)}"></span> ${escapeHtml(subj.name)}`;

    if (folder) {
      $("readerFolderPill").classList.remove("hidden");
      $("readerFolderPill").textContent = `${folder.icon || "📁"} ${folder.name}`;
    } else {
      $("readerFolderPill").classList.add("hidden");
    }

    $("readerDateInfo").textContent = `Actualizado ${formatDate(note.updatedAt)} · ${stats.words} palabras (${stats.mins} min)`;
    $("readerFavBtn").textContent = note.favorite ? "★" : "☆";
    $("readerFavBtn").style.color = note.favorite ? "#f59e0b" : "";

    $("readerTitle").textContent = note.title;
    $("readerSummary").textContent = note.summary || "";
    $("readerSummary").classList.toggle("hidden", !note.summary);

    $("readerTags").innerHTML = (note.tags || [])
      .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
      .join("");

    $("readerMarkdownBody").innerHTML = renderMarkdown(note.content);

    const atts = note.attachments || [];
    const attSec = $("readerAttachmentsSection");
    const attGrid = $("readerAttachmentsGrid");
    if (!atts.length) {
      attSec.classList.add("hidden");
      attGrid.innerHTML = "";
    } else {
      attSec.classList.remove("hidden");
      attGrid.innerHTML = atts
        .map((a) => `
          <div class="reader-att-card" data-att-id="${escapeHtml(a.id)}">
            <div class="reader-att-preview" id="reader-att-prev-${escapeHtml(a.id)}">
              ${a.isImage ? "🖼️" : a.type === "application/pdf" ? "📄" : "📝"}
            </div>
            <div class="reader-att-caption" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</div>
          </div>
        `)
        .join("");

      for (const a of atts) {
        if (a.isImage) {
          const url = await resolveFileUrl(a.id);
          const box = $(`reader-att-prev-${a.id}`);
          if (url && box) box.innerHTML = `<img src="${url}" alt="${escapeHtml(a.name)}" />`;
        }
      }

      attGrid.querySelectorAll(".reader-att-card").forEach((el) => {
        el.addEventListener("click", () => {
          const att = atts.find((x) => x.id === el.dataset.attId);
          if (att) openFilePreview(att);
        });
      });
    }

    openModal("noteReaderModal");
  }

  async function openFilePreview(att) {
    const url = await resolveFileUrl(att.id);
    if (!url) {
      toast("No se pudo cargar el archivo adjunto.", "⚠️");
      return;
    }
    $("filePreviewTitle").textContent = `${att.name} (${formatBytes(att.size)})`;
    const dl = $("filePreviewDownload");
    dl.href = url;
    dl.download = att.name;

    const body = $("filePreviewContent");
    if (att.isImage) {
      body.innerHTML = `<img src="${url}" alt="${escapeHtml(att.name)}" />`;
    } else if (att.type === "application/pdf" || att.name.toLowerCase().endsWith(".pdf")) {
      body.innerHTML = `<iframe src="${url}" title="${escapeHtml(att.name)}"></iframe>`;
    } else {
      body.innerHTML = `<div style="text-align:center; padding: 32px;">
        <div style="font-size: 2.5rem; margin-bottom: 10px;">📄</div>
        <p><strong>${escapeHtml(att.name)}</strong></p>
        <p class="muted-sm">Usa el botón "Descargar" arriba para abrir este documento.</p>
      </div>`;
    }
    openModal("filePreviewModal");
  }

  // ========================================================================
  // VIEW 2: CREATE / EDIT NOTE, FILE UPLOAD & SMART IMAGE OCR
  // ========================================================================

  function populateEditorSelects() {
    const subjSelect = $("noteSubjectSelect");
    const prevSubj = subjSelect.value;
    subjSelect.innerHTML = data.subjects
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`)
      .join("");
    if (prevSubj && data.subjects.some((s) => s.id === prevSubj)) subjSelect.value = prevSubj;

    const foldSelect = $("noteFolderSelect");
    const prevFold = foldSelect.value;
    foldSelect.innerHTML =
      `<option value="">Sin carpeta</option>` +
      data.folders.map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.icon || "📁")} ${escapeHtml(f.name)}</option>`).join("");
    if (prevFold && data.folders.some((f) => f.id === prevFold)) foldSelect.value = prevFold;
  }

  function renderCoverColorPicker() {
    $("coverColorPicker").innerHTML = COVER_GRADIENTS.map(
      (g) => `
        <button
          type="button"
          class="color-swatch ${ui.editorCoverColor === g.id ? "selected" : ""}"
          data-color-id="${g.id}"
          style="background: ${g.value}"
          title="${g.label}"
        ></button>
      `
    ).join("");

    $("coverColorPicker").querySelectorAll(".color-swatch").forEach((sw) => {
      sw.addEventListener("click", () => {
        ui.editorCoverColor = sw.dataset.colorId;
        renderCoverColorPicker();
      });
    });
  }

  function resetNoteEditor() {
    populateEditorSelects();
    $("editingNoteId").value = "";
    $("editorPageTitle").textContent = "Crear o subir un apunte";
    $("noteTitleInput").value = "";
    $("noteSummaryInput").value = "";
    $("noteTagsInput").value = "";
    $("noteContentInput").value = "";
    if (data.subjects[0]) $("noteSubjectSelect").value = data.subjects[0].id;
    $("noteFolderSelect").value = "";
    ui.editorCoverColor = "violet";
    ui.editorAttachments = [];
    ui.editorCoverAttachmentId = null;
    $("ocrProgressBox").classList.add("hidden");
    renderCoverColorPicker();
    renderEditorAttachments();
    updateLivePreview();
  }

  function loadNoteIntoEditor(noteId) {
    const note = data.notes.find((n) => n.id === noteId);
    if (!note) return;
    populateEditorSelects();
    $("editingNoteId").value = note.id;
    $("editorPageTitle").textContent = "Editar apunte";
    $("noteTitleInput").value = note.title;
    $("noteSubjectSelect").value = note.subjectId || (data.subjects[0]?.id || "");
    $("noteFolderSelect").value = note.folderId || "";
    $("noteSummaryInput").value = note.summary || "";
    $("noteTagsInput").value = (note.tags || []).join(", ");
    $("noteContentInput").value = note.content || "";
    ui.editorCoverColor = note.coverColor || "violet";
    ui.editorAttachments = (note.attachments || []).map((a) => ({ ...a }));
    ui.editorCoverAttachmentId = note.coverAttachmentId || null;
    $("ocrProgressBox").classList.add("hidden");
    renderCoverColorPicker();
    renderEditorAttachments();
    updateLivePreview();
    navigate("create", { keepEditorState: true });
  }

  function updateLivePreview() {
    const raw = $("noteContentInput").value;
    $("editorLivePreview").innerHTML = renderMarkdown(raw);
    const stats = readingStats(raw);
    $("editorWordCount").textContent = `${stats.words} palabras · ${stats.mins} min de lectura`;
  }

  async function runImageOcrAnalysis(attId, fileName, forceLocal = false) {
    const dataUrl = await resolveFileUrl(attId);
    if (!dataUrl) {
      toast("No se encontró la imagen para analizar.", "⚠️");
      return;
    }

    const box = $("ocrProgressBox");
    const label = $("ocrProgressLabel");
    const pctEl = $("ocrProgressPct");
    const fill = $("ocrProgressFill");
    const actionRow = $("ocrActionRow");
    box.classList.remove("hidden");
    actionRow.classList.add("hidden");
    actionRow.innerHTML = "";

    try {
      const res = await AI.analyzeImageAttachment(
        dataUrl,
        fileName,
        (pct, msg) => {
          label.textContent = msg;
          pctEl.textContent = `${pct}%`;
          fill.style.width = `${pct}%`;
        },
        { forceLocal }
      );

      const ta = $("noteContentInput");
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${res.markdown}` : res.markdown;

      if (!$("noteTitleInput").value.trim() && res.suggestedTitle) {
        $("noteTitleInput").value = res.suggestedTitle;
      }
      if (!$("noteTagsInput").value.trim() && res.detectedTerms?.length) {
        $("noteTagsInput").value = res.detectedTerms.slice(0, 4).join(", ");
      }
      updateLivePreview();
      toast(
        res.engine.startsWith("gemini-vision")
          ? `¡Imagen transcrita con ${res.engine}!`
          : "Transcripción local básica lista (conecta Gemini para mayor precisión)",
        "📸"
      );
      setTimeout(() => box.classList.add("hidden"), 1300);
    } catch (err) {
      console.error(err);
      if (err && err.code === "NEED_GEMINI_KEY") {
        ui.pendingVisionAtt = { id: attId, name: fileName };
        label.textContent = "🔑 Para transcribir imágenes con alta precisión conecta tu API Key gratuita de Gemini:";
        pctEl.textContent = "Sin clave";
        fill.style.width = "0%";
        actionRow.classList.remove("hidden");
        actionRow.innerHTML = `
          <button type="button" class="btn btn-primary btn-sm" id="ocrConnectGeminiBtn">🔑 Conectar Gemini y transcribir ahora</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ocrFallbackLocalBtn">Usar OCR local básico</button>
        `;
        $("ocrConnectGeminiBtn").addEventListener("click", () => $("aiSettingsModalBtn").click());
        $("ocrFallbackLocalBtn").addEventListener("click", () => runImageOcrAnalysis(attId, fileName, true));
      } else {
        label.textContent = `❌ Error de Gemini Vision: ${err.message || "verifica tu API Key o conexión"}`;
        pctEl.textContent = "Error";
        fill.style.width = "0%";
        actionRow.classList.remove("hidden");
        actionRow.innerHTML = `
          <button type="button" class="btn btn-primary btn-sm" id="ocrRetryGeminiBtn">🔄 Reintentar con Gemini</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ocrFixKeyBtn">⚙️ Revisar API Key</button>
          <button type="button" class="btn btn-ghost btn-sm" id="ocrFallbackLocalBtn">Usar OCR local básico</button>
        `;
        $("ocrRetryGeminiBtn").addEventListener("click", () => runImageOcrAnalysis(attId, fileName, false));
        $("ocrFixKeyBtn").addEventListener("click", () => $("aiSettingsModalBtn").click());
        $("ocrFallbackLocalBtn").addEventListener("click", () => runImageOcrAnalysis(attId, fileName, true));
        toast(`Error en Gemini Vision: ${err.message || "revisa tu API Key"}`, "⚠️");
      }
    }
  }

  async function handleFilesSelected(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const autoAnalyze = $("autoAnalyzeImagesToggle")?.checked;
    const newlyUploadedImages = [];

    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".md") || lower.endsWith(".txt")) {
        const text = await Storage.readFileAsText(file);
        const ta = $("noteContentInput");
        ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${text}` : text;
        if (!$("noteTitleInput").value.trim()) {
          $("noteTitleInput").value = file.name.replace(/\.(md|txt)$/i, "");
        }
        updateLivePreview();
        toast(`Texto importado desde "${file.name}"`, "📝");
        continue;
      }

      if (file.size > 15 * 1024 * 1024) {
        toast(`"${file.name}" supera el límite recomendado de 15 MB.`, "⚠️");
        continue;
      }

      const dataUrl = await Storage.readFileAsDataURL(file);
      const id = uid("att");
      const saved = await Storage.saveFileData(id, dataUrl);
      if (!saved) {
        toast(`No se pudo almacenar "${file.name}" localmente.`, "⚠️");
        continue;
      }
      ui.fileUrlCache.set(id, dataUrl);
      const isImage = file.type.startsWith("image/");
      ui.editorAttachments.push({
        id,
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        isImage,
      });

      if (isImage) {
        if (!ui.editorCoverAttachmentId) ui.editorCoverAttachmentId = id;
        newlyUploadedImages.push({ id, name: file.name });
      }
      if (!$("noteTitleInput").value.trim()) {
        $("noteTitleInput").value = file.name.replace(/\.[^.]+$/, "");
      }
    }

    await renderEditorAttachments();
    $("fileUploadInput").value = "";

    // Automatically run OCR + Key Points + Complementary Info on uploaded images!
    if (autoAnalyze && newlyUploadedImages.length) {
      for (const img of newlyUploadedImages) {
        await runImageOcrAnalysis(img.id, img.name);
      }
    }
  }

  async function renderEditorAttachments() {
    const list = $("editorAttachmentsList");
    if (!ui.editorAttachments.length) {
      list.innerHTML = "";
      return;
    }

    list.innerHTML = ui.editorAttachments
      .map((a) => {
        const isCover = ui.editorCoverAttachmentId === a.id;
        return `
          <div class="att-chip" data-att-id="${escapeHtml(a.id)}">
            <div class="att-thumb" id="ed-thumb-${escapeHtml(a.id)}">${a.isImage ? "🖼️" : "📄"}</div>
            <div class="att-info">
              <span class="att-name" title="${escapeHtml(a.name)}">${escapeHtml(a.name)}</span>
              <span class="muted-xs">${formatBytes(a.size)}</span>
            </div>
            <div class="att-actions">
              ${a.isImage ? `<button type="button" class="ocr-analyze-btn" data-analyze-att="${escapeHtml(a.id)}" title="Transcribir con Gemini Vision, sacar lo más importante y añadir contexto">✨ Transcribir con Gemini</button>` : ""}
              ${a.isImage ? `<button type="button" class="cover-badge-btn ${isCover ? "active" : ""}" data-set-cover="${escapeHtml(a.id)}">${isCover ? "Portada ✓" : "Portada"}</button>` : ""}
              <button type="button" class="icon-btn danger" data-remove-att="${escapeHtml(a.id)}" title="Quitar archivo">✕</button>
            </div>
          </div>
        `;
      })
      .join("");

    for (const a of ui.editorAttachments) {
      if (a.isImage) {
        const url = await resolveFileUrl(a.id);
        const th = $(`ed-thumb-${a.id}`);
        if (url && th) th.innerHTML = `<img class="att-thumb" src="${url}" alt="" />`;
      }
    }

    list.querySelectorAll("[data-analyze-att]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const att = ui.editorAttachments.find((a) => a.id === btn.dataset.analyzeAtt);
        if (att) runImageOcrAnalysis(att.id, att.name);
      });
    });

    list.querySelectorAll("[data-set-cover]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.setCover;
        ui.editorCoverAttachmentId = ui.editorCoverAttachmentId === id ? null : id;
        renderEditorAttachments();
      });
    });

    list.querySelectorAll("[data-remove-att]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.removeAtt;
        ui.editorAttachments = ui.editorAttachments.filter((a) => a.id !== id);
        if (ui.editorCoverAttachmentId === id) ui.editorCoverAttachmentId = null;
        renderEditorAttachments();
      });
    });
  }

  function applyMarkdownToolbar(action) {
    const ta = $("noteContentInput");
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const sel = ta.value.slice(start, end);
    let insert = "";
    let cursorOffset = 0;

    switch (action) {
      case "h2": insert = `\n## ${sel || "Subtítulo"}\n`; break;
      case "h3": insert = `\n### ${sel || "Sección"}\n`; break;
      case "bold": insert = `**${sel || "texto en negrita"}**`; cursorOffset = sel ? 0 : -2; break;
      case "italic": insert = `*${sel || "cursiva"}*`; cursorOffset = sel ? 0 : -1; break;
      case "highlight": insert = `==${sel || "concepto clave"}==`; cursorOffset = sel ? 0 : -2; break;
      case "ul": insert = `\n- ${sel || "Elemento de lista"}`; break;
      case "check": insert = `\n- [ ] ${sel || "Tema por repasar"}`; break;
      case "quote": insert = `\n> 💡 **Nota:** ${sel || "Escribe aquí un truco o recordatorio clave."}\n`; break;
      case "code": insert = `\n\`\`\`\n${sel || "// código o fórmula"}\n\`\`\`\n`; break;
      case "qa": insert = `\n- ${sel || "¿Pregunta de repaso?"} :: Respuesta clara aquí`; break;
      default: return;
    }

    ta.value = ta.value.slice(0, start) + insert + ta.value.slice(end);
    const newPos = start + insert.length + cursorOffset;
    ta.focus();
    ta.setSelectionRange(newPos, newPos);
    updateLivePreview();
  }

  function saveCurrentNote() {
    const title = $("noteTitleInput").value.trim();
    const subjectId = $("noteSubjectSelect").value;
    const folderId = $("noteFolderSelect").value || null;
    const summary = $("noteSummaryInput").value.trim();
    const content = $("noteContentInput").value;
    const tags = $("noteTagsInput")
      .value.split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    if (!title) {
      toast("Añade un título para tu apunte.", "⚠️");
      $("noteTitleInput").focus();
      return;
    }
    if (!content.trim() && !ui.editorAttachments.length) {
      toast("Escribe contenido o sube al menos un archivo.", "⚠️");
      $("noteContentInput").focus();
      return;
    }

    const editingId = $("editingNoteId").value;
    const now = Date.now();

    if (editingId) {
      const note = data.notes.find((n) => n.id === editingId);
      if (note) {
        note.title = title;
        note.subjectId = subjectId;
        note.folderId = folderId;
        note.summary = summary;
        note.tags = tags;
        note.content = content;
        note.coverColor = ui.editorCoverColor;
        note.attachments = ui.editorAttachments.slice();
        note.coverAttachmentId = ui.editorCoverAttachmentId;
        note.updatedAt = now;
      }
      persist();
      toast("Apunte actualizado correctamente", "✅");
    } else {
      data.notes.unshift({
        id: uid("note"),
        title,
        subjectId,
        folderId,
        summary,
        tags,
        content,
        coverColor: ui.editorCoverColor,
        attachments: ui.editorAttachments.slice(),
        coverAttachmentId: ui.editorCoverAttachmentId,
        favorite: false,
        createdAt: now,
        updatedAt: now,
      });
      persist();
      toast("¡Apunte guardado en tu biblioteca!", "📚");
    }

    navigate("feed");
  }

  async function deleteNote(noteId) {
    const note = data.notes.find((n) => n.id === noteId);
    if (!note) return;
    if (!confirm(`¿Seguro que quieres eliminar "${note.title}"?`)) return;

    for (const a of note.attachments || []) {
      await Storage.deleteFileData(a.id);
      ui.fileUrlCache.delete(a.id);
    }

    data.notes = data.notes.filter((n) => n.id !== noteId);
    persist();
    closeModal("noteReaderModal");
    renderFeedView();
    toast("Apunte eliminado", "🗑️");
  }

  // ========================================================================
  // VIEW 3: STUDY HUB (PATH, QUIZZES, GAMES, AUDIO, FLASHCARDS, POMODORO)
  // ========================================================================

  function switchStudyTab(tab, preselectNoteId = null) {
    if (Extras) {
      Extras.stopActiveGameTimers();
      if (tab !== "audio") Extras.stopSpeech();
    }
    if (Studio && tab !== "studio") Studio.stopVideoPlayback();

    ui.studyTab = tab;
    document.querySelectorAll(".study-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.studyTab === tab);
    });
    document.querySelectorAll(".study-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `panel-${tab}`);
    });
    document.querySelectorAll('.nav-item[data-nav="study"]').forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.studyTab === tab && ui.view === "study");
    });

    if (tab === "studio" && Studio) Studio.renderStudioHub(preselectNoteId);
    if (tab === "path") Extras.renderPathView(preselectNoteId);
    if (tab === "quizzes") renderQuizzesOverview();
    if (tab === "games") Extras.renderGamesView(preselectNoteId);
    if (tab === "audio") Extras.renderAudioStudioView(preselectNoteId);
    if (tab === "flashcards") renderDecksOverview();
    if (tab === "pomodoro") renderPomodoroStats();
  }

  function fillSubjectFilterSelect(selectEl) {
    const prev = selectEl.value || "all";
    selectEl.innerHTML =
      `<option value="all">Todas las materias</option>` +
      data.subjects.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("");
    selectEl.value = prev;
  }

  // ---------- FLASHCARDS ----------
  function renderDecksOverview() {
    $("flashcardsOverview").classList.remove("hidden");
    $("flashcardsPlayer").classList.add("hidden");

    const filterSel = $("fcSubjectFilter");
    fillSubjectFilterSelect(filterSel);
    const subjFilter = filterSel.value;

    const list = subjFilter === "all" ? data.decks : data.decks.filter((d) => d.subjectId === subjFilter);
    const grid = $("decksGrid");

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">🃏</div>
          <h3>Aún no tienes mazos en esta vista</h3>
          <p>Crea un mazo manual o genera flashcards automáticamente desde cualquiera de tus apuntes.</p>
          <div class="empty-actions">
            <button class="btn btn-secondary" id="emptyAutoGenBtn">✨ Generar desde apunte</button>
            <button class="btn btn-primary" id="emptyNewDeckBtn">＋ Nuevo mazo</button>
          </div>
        </div>
      `;
      $("emptyAutoGenBtn")?.addEventListener("click", () => openAutoGenModal());
      $("emptyNewDeckBtn")?.addEventListener("click", () => openDeckEditor(null));
      return;
    }

    grid.innerHTML = list
      .map((deck) => {
        const subj = getSubject(deck.subjectId);
        const total = deck.cards.length;
        const mastered = deck.cards.filter((c) => c.mastered).length;
        const pct = total ? Math.round((mastered / total) * 100) : 0;

        return `
          <div class="deck-card">
            <div class="deck-card-top">
              <span class="subject-pill" style="background: var(--surface-2); border: 1px solid var(--border); color: var(--text);">
                <span class="chip-dot" style="background:${escapeHtml(subj.color)}"></span>
                ${escapeHtml(subj.name)}
              </span>
              <div>
                <button class="icon-btn" data-edit-deck="${escapeHtml(deck.id)}" title="Editar mazo">✏️</button>
                <button class="icon-btn danger" data-del-deck="${escapeHtml(deck.id)}" title="Eliminar mazo">🗑️</button>
              </div>
            </div>
            <div>
              <h3 class="deck-title">${escapeHtml(deck.title)}</h3>
              <div class="deck-meta">${total} tarjetas · ${mastered} dominadas (${pct}%)</div>
            </div>
            <div class="progress-track">
              <div class="progress-fill" style="width:${pct}%"></div>
            </div>
            <div class="deck-actions">
              <button class="btn btn-primary btn-sm" data-play-deck="${escapeHtml(deck.id)}" ${!total ? "disabled" : ""}>▶ Estudiar</button>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-play-deck]").forEach((btn) => {
      btn.addEventListener("click", () => startFlashcardSession(btn.dataset.playDeck));
    });
    grid.querySelectorAll("[data-edit-deck]").forEach((btn) => {
      btn.addEventListener("click", () => openDeckEditor(btn.dataset.editDeck));
    });
    grid.querySelectorAll("[data-del-deck]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const deck = data.decks.find((d) => d.id === btn.dataset.delDeck);
        if (deck && confirm(`¿Eliminar el mazo "${deck.title}"?`)) {
          data.decks = data.decks.filter((d) => d.id !== deck.id);
          persist();
          renderDecksOverview();
          toast("Mazo eliminado", "🗑️");
        }
      });
    });
  }

  function startFlashcardSession(deckId, shuffle = false) {
    const deck = data.decks.find((d) => d.id === deckId);
    if (!deck || !deck.cards.length) return;
    ui.fcDeckId = deckId;
    ui.fcOnlyReview = $("fcOnlyReviewToggle").checked;

    let queue = deck.cards.slice();
    if (ui.fcOnlyReview) {
      const pending = queue.filter((c) => !c.mastered);
      if (pending.length) queue = pending;
      else {
        toast("¡Ya dominas todas las tarjetas! Mostrando el mazo completo.", "🎉");
        $("fcOnlyReviewToggle").checked = false;
        ui.fcOnlyReview = false;
      }
    }
    if (shuffle) queue = AI.shuffleArray(queue);

    ui.fcQueue = queue;
    ui.fcIndex = 0;
    ui.fcFlipped = false;

    $("flashcardsOverview").classList.add("hidden");
    $("flashcardsPlayer").classList.remove("hidden");
    $("fcCompletionCard").classList.add("hidden");
    $("flashcardStage").classList.remove("hidden");
    $("fcActionsBar").classList.remove("hidden");
    $("fcPlayerDeckTitle").textContent = deck.title;

    renderActiveFlashcard();
  }

  function renderActiveFlashcard() {
    const total = ui.fcQueue.length;
    if (ui.fcIndex >= total) {
      const deck = data.decks.find((d) => d.id === ui.fcDeckId);
      const mastered = deck ? deck.cards.filter((c) => c.mastered).length : 0;
      const deckTotal = deck ? deck.cards.length : total;
      $("flashcardStage").classList.add("hidden");
      $("fcActionsBar").classList.add("hidden");
      $("fcCompletionCard").classList.remove("hidden");
      $("fcProgressBar").style.width = "100%";
      $("fcCompletionSummary").textContent = `Repasaste ${total} tarjetas. Actualmente dominas ${mastered} de ${deckTotal} en este mazo.`;
      return;
    }

    const card = ui.fcQueue[ui.fcIndex];
    ui.fcFlipped = false;
    $("flashcardCard").classList.remove("is-flipped");
    $("fcFrontText").textContent = card.front;
    $("fcBackText").textContent = card.back;
    $("fcPlayerProgressText").textContent = `${ui.fcIndex + 1} / ${total}`;
    $("fcProgressBar").style.width = `${Math.round((ui.fcIndex / total) * 100)}%`;

    const statusEl = $("fcMasteryStatus");
    if (card.mastered) {
      statusEl.textContent = "✅ Dominada";
      statusEl.className = "fc-status-pill mastered";
    } else {
      statusEl.textContent = "🔁 En repaso";
      statusEl.className = "fc-status-pill review";
    }
    $("fcPrevBtn").disabled = ui.fcIndex === 0;
  }

  function flipActiveCard() {
    ui.fcFlipped = !ui.fcFlipped;
    $("flashcardCard").classList.toggle("is-flipped", ui.fcFlipped);
  }

  function rateCurrentCard(isMastered) {
    const card = ui.fcQueue[ui.fcIndex];
    const deck = data.decks.find((d) => d.id === ui.fcDeckId);
    if (!card || !deck) return;
    const realCard = deck.cards.find((c) => c.id === card.id);
    if (realCard) realCard.mastered = isMastered;
    card.mastered = isMastered;
    persist();
    ui.fcIndex++;
    renderActiveFlashcard();
  }

  function openDeckEditor(deckId) {
    const deck = deckId ? data.decks.find((d) => d.id === deckId) : null;
    $("editingDeckId").value = deck ? deck.id : "";
    $("deckModalTitle").textContent = deck ? "Editar mazo de flashcards" : "Nuevo mazo de flashcards";
    $("deckTitleInput").value = deck ? deck.title : "";

    const sel = $("deckSubjectSelect");
    sel.innerHTML = data.subjects.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("");
    if (deck?.subjectId) sel.value = deck.subjectId;

    const list = $("deckCardsList");
    list.innerHTML = "";
    const cards = deck?.cards?.length ? deck.cards : [{ front: "", back: "" }, { front: "", back: "" }];
    cards.forEach((c) => appendCardEditorRow(c.front, c.back, c.id, c.mastered));
    updateDeckEditorCount();
    openModal("deckEditorModal");
  }

  function appendCardEditorRow(front = "", back = "", cardId = "", mastered = false) {
    const row = document.createElement("div");
    row.className = "card-editor-row";
    row.dataset.cardId = cardId || uid("card");
    row.dataset.mastered = mastered ? "1" : "0";
    row.innerHTML = `
      <div class="card-editor-row-head">
        <span class="row-num">Tarjeta</span>
        <button type="button" class="icon-btn danger remove-card-row" title="Eliminar tarjeta">✕</button>
      </div>
      <div class="card-pair-grid">
        <textarea rows="2" class="fc-in-front" placeholder="Pregunta o concepto...">${escapeHtml(front)}</textarea>
        <textarea rows="2" class="fc-in-back" placeholder="Respuesta o definición...">${escapeHtml(back)}</textarea>
      </div>
    `;
    row.querySelector(".remove-card-row").addEventListener("click", () => {
      row.remove();
      updateDeckEditorCount();
    });
    $("deckCardsList").appendChild(row);
    updateDeckEditorCount();
  }

  function updateDeckEditorCount() {
    const rows = $("deckCardsList").querySelectorAll(".card-editor-row");
    $("deckCardsCount").textContent = rows.length;
    rows.forEach((r, idx) => (r.querySelector(".row-num").textContent = `Tarjeta #${idx + 1}`));
  }

  function saveDeckFromModal(e) {
    e.preventDefault();
    const title = $("deckTitleInput").value.trim();
    const subjectId = $("deckSubjectSelect").value;
    if (!title) return;

    const cards = [];
    $("deckCardsList").querySelectorAll(".card-editor-row").forEach((row) => {
      const front = row.querySelector(".fc-in-front").value.trim();
      const back = row.querySelector(".fc-in-back").value.trim();
      if (front && back) {
        cards.push({ id: row.dataset.cardId || uid("card"), front, back, mastered: row.dataset.mastered === "1" });
      }
    });

    if (!cards.length) {
      toast("Añade al menos una tarjeta completa.", "⚠️");
      return;
    }

    const editingId = $("editingDeckId").value;
    if (editingId) {
      const deck = data.decks.find((d) => d.id === editingId);
      if (deck) {
        deck.title = title;
        deck.subjectId = subjectId;
        deck.cards = cards;
      }
      toast("Mazo actualizado", "✅");
    } else {
      data.decks.unshift({ id: uid("deck"), title, subjectId, noteId: null, createdAt: Date.now(), cards });
      toast("¡Mazo de flashcards creado!", "🃏");
    }

    persist();
    closeModal("deckEditorModal");
    renderDecksOverview();
  }

  function openAutoGenModal(preselectNoteId = null) {
    if (!data.notes.length) {
      toast("Primero crea al menos un apunte para generar flashcards.", "ℹ️");
      return;
    }
    const sel = $("autoGenNoteSelect");
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(getSubject(n.subjectId).name)})</option>`)
      .join("");
    if (preselectNoteId) sel.value = preselectNoteId;
    updateAutoGenPreview();
    openModal("autoGenModal");
  }

  function updateAutoGenPreview() {
    const note = data.notes.find((n) => n.id === $("autoGenNoteSelect").value);
    const box = $("autoGenPreviewInfo");
    if (!note) { box.textContent = ""; return; }
    const extracted = extractFlashcardsFromMarkdown(note.content);
    if (!extracted.length) {
      box.innerHTML = `⚠️ No detectamos pares automáticos en este apunte. Añade líneas como <code>**Concepto**: explicación</code> o <code>Pregunta :: Respuesta</code>.`;
      $("confirmAutoGenBtn").disabled = true;
    } else {
      box.innerHTML = `✅ Detectamos <strong>${extracted.length} tarjetas listas</strong> a partir de "${escapeHtml(note.title)}".`;
      $("confirmAutoGenBtn").disabled = false;
    }
  }

  function confirmAutoGenerateDeck() {
    const note = data.notes.find((n) => n.id === $("autoGenNoteSelect").value);
    if (!note) return;
    const extracted = extractFlashcardsFromMarkdown(note.content);
    if (!extracted.length) return;

    const newDeck = {
      id: uid("deck"),
      title: `Repaso: ${note.title}`,
      subjectId: note.subjectId,
      noteId: note.id,
      createdAt: Date.now(),
      cards: extracted.map((c) => ({ id: uid("card"), front: c.front, back: c.back, mastered: false })),
    };
    data.decks.unshift(newDeck);
    persist();
    closeModal("autoGenModal");
    navigate("study", { studyTab: "flashcards" });
    startFlashcardSession(newDeck.id);
    toast(`¡Se generaron ${newDeck.cards.length} flashcards!`, "✨");
  }

  // ---------- QUIZZES (UPGRADED MULTI-TYPE + AUTO-GENERATOR) ----------
  function openAutoQuizModal(preselectNoteId = null) {
    if (!data.notes.length) {
      toast("Primero crea al menos un apunte para generar un quiz.", "ℹ️");
      return;
    }
    const sel = $("autoQuizNoteSelect");
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(getSubject(n.subjectId).name)})</option>`)
      .join("");
    if (preselectNoteId && data.notes.some((n) => n.id === preselectNoteId)) {
      sel.value = preselectNoteId;
    }
    openModal("autoQuizModal");
  }

  async function handleGenerateAutoQuiz(e) {
    e.preventDefault();
    const note = data.notes.find((n) => n.id === $("autoQuizNoteSelect").value);
    if (!note) return;

    const count = Number($("autoQuizCountInput").value) || 6;
    const difficulty = $("autoQuizDifficulty").value || "medium";
    const checkedTypes = Array.from(document.querySelectorAll('input[name="autoQuizType"]:checked')).map((el) => el.value);

    if (!checkedTypes.length) {
      toast("Selecciona al menos un tipo de pregunta.", "⚠️");
      return;
    }

    const btn = $("confirmAutoQuizBtn");
    btn.disabled = true;
    btn.textContent = "✨ Generando preguntas...";

    try {
      const questions = await AI.generateQuizFromNote(note, { count, types: checkedTypes, difficulty });
      if (!questions.length) {
        toast("El apunte necesita un poco más de contenido para generar preguntas.", "⚠️");
        return;
      }
      const newQuiz = {
        id: uid("quiz"),
        title: `Quiz: ${note.title}`,
        subjectId: note.subjectId,
        noteId: note.id,
        bestScore: null,
        attempts: 0,
        questions,
      };
      data.quizzes.unshift(newQuiz);
      persist();
      closeModal("autoQuizModal");
      navigate("study", { studyTab: "quizzes" });
      startQuiz(newQuiz.id);
      toast(`¡Quiz creado con ${questions.length} preguntas personalizadas!`, "📝");
    } catch (err) {
      toast("No se pudo generar el quiz.", "⚠️");
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ Generar y empezar";
    }
  }

  function renderQuizzesOverview() {
    $("quizzesOverview").classList.remove("hidden");
    $("quizPlayer").classList.add("hidden");

    const filterSel = $("quizSubjectFilter");
    fillSubjectFilterSelect(filterSel);
    const subjFilter = filterSel.value;

    const list = subjFilter === "all" ? data.quizzes : data.quizzes.filter((q) => q.subjectId === subjFilter);
    const grid = $("quizzesGrid");

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-icon">📝</div>
          <h3>Aún no hay quizzes en esta materia</h3>
          <p>Genera automáticamente quizzes con selección múltiple, unir con líneas, completar y argumentar a partir de tus apuntes.</p>
          <div class="empty-actions">
            <button class="btn btn-primary" id="emptyAutoQuizBtn">✨ Generar desde apunte</button>
            <button class="btn btn-secondary" id="emptyNewQuizBtn">＋ Crear manual</button>
          </div>
        </div>
      `;
      $("emptyAutoQuizBtn")?.addEventListener("click", () => openAutoQuizModal());
      $("emptyNewQuizBtn")?.addEventListener("click", () => openQuizEditor(null));
      return;
    }

    grid.innerHTML = list
      .map((quiz) => {
        const subj = getSubject(quiz.subjectId);
        const best = quiz.bestScore !== null && quiz.bestScore !== undefined ? `${quiz.bestScore}%` : "Sin intentos";
        const uniqueTypes = new Set(quiz.questions.map((q) => q.type || "single"));
        const typeTag = uniqueTypes.size > 1 ? ` · ${uniqueTypes.size} tipos` : "";
        return `
          <div class="deck-card">
            <div class="deck-card-top">
              <span class="subject-pill" style="background: var(--surface-2); border: 1px solid var(--border); color: var(--text);">
                <span class="chip-dot" style="background:${escapeHtml(subj.color)}"></span>
                ${escapeHtml(subj.name)}
              </span>
              <div>
                <button class="icon-btn" data-edit-quiz="${escapeHtml(quiz.id)}" title="Editar quiz">✏️</button>
                <button class="icon-btn danger" data-del-quiz="${escapeHtml(quiz.id)}" title="Eliminar quiz">🗑️</button>
              </div>
            </div>
            <div>
              <h3 class="deck-title">${escapeHtml(quiz.title)}</h3>
              <div class="deck-meta">${quiz.questions.length} preguntas${typeTag} · Mejor nota: <strong>${best}</strong></div>
            </div>
            <div class="deck-actions">
              <button class="btn btn-primary btn-sm" data-play-quiz="${escapeHtml(quiz.id)}" ${!quiz.questions.length ? "disabled" : ""}>▶ Empezar quiz</button>
            </div>
          </div>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-play-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => startQuiz(btn.dataset.playQuiz));
    });
    grid.querySelectorAll("[data-edit-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => openQuizEditor(btn.dataset.editQuiz));
    });
    grid.querySelectorAll("[data-del-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const qz = data.quizzes.find((q) => q.id === btn.dataset.delQuiz);
        if (qz && confirm(`¿Eliminar el quiz "${qz.title}"?`)) {
          data.quizzes = data.quizzes.filter((q) => q.id !== qz.id);
          persist();
          renderQuizzesOverview();
          toast("Quiz eliminado", "🗑️");
        }
      });
    });
  }

  function startQuiz(quizId) {
    const quiz = data.quizzes.find((q) => q.id === quizId);
    if (!quiz || !quiz.questions.length) return;
    ui.quizId = quizId;
    ui.quizIndex = 0;
    ui.quizScore = 0;
    ui.quizAnswers = [];

    $("quizzesOverview").classList.add("hidden");
    $("quizPlayer").classList.remove("hidden");
    $("quizQuestionCard").classList.remove("hidden");
    $("quizResultCard").classList.add("hidden");
    $("quizPlayerTitle").textContent = quiz.title;

    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const quiz = data.quizzes.find((q) => q.id === ui.quizId);
    if (!quiz) return;
    const total = quiz.questions.length;
    if (ui.quizIndex >= total) {
      finishQuiz(quiz);
      return;
    }

    const q = quiz.questions[ui.quizIndex];
    $("quizPlayerProgressText").textContent = `Pregunta ${ui.quizIndex + 1} de ${total}`;
    $("quizLiveScore").textContent = `Aciertos: ${ui.quizScore}`;
    $("quizProgressBar").style.width = `${Math.round((ui.quizIndex / total) * 100)}%`;

    const nextBtn = $("quizNextQuestionBtn");
    nextBtn.classList.add("hidden");

    const host = $("quizDynamicQuestionHost");
    Extras.renderInteractiveQuestion(host, q, (result) => {
      if (result.isCorrect) ui.quizScore++;
      ui.quizAnswers.push(result);
      $("quizLiveScore").textContent = `Aciertos: ${ui.quizScore}`;
      nextBtn.textContent = ui.quizIndex + 1 === total ? "Ver resultados →" : "Siguiente pregunta →";
      nextBtn.classList.remove("hidden");
    });
  }

  function finishQuiz(quiz) {
    const total = quiz.questions.length;
    const pct = Math.round((ui.quizScore / total) * 100);
    quiz.attempts = (quiz.attempts || 0) + 1;
    if (quiz.bestScore === null || quiz.bestScore === undefined || pct > quiz.bestScore) {
      quiz.bestScore = pct;
    }
    data.stats.quizzesCompleted = (data.stats.quizzesCompleted || 0) + 1;
    data.stats.totalXp = (data.stats.totalXp || 0) + Math.max(15, Math.round(pct * 0.5));
    persist();

    $("quizProgressBar").style.width = "100%";
    $("quizQuestionCard").classList.add("hidden");
    $("quizResultCard").classList.remove("hidden");
    $("quizResultEmoji").textContent = pct >= 80 ? "🏆" : pct >= 50 ? "👏" : "💪";
    $("quizResultHeadline").textContent = pct >= 80 ? "¡Excelente dominio!" : pct >= 50 ? "¡Buen progreso!" : "Buen repaso, ¡sigue practicando!";
    $("quizFinalScoreText").textContent = `${ui.quizScore} de ${total} aciertos (${pct}%)`;

    $("quizReviewList").innerHTML = ui.quizAnswers
      .map(
        (ans, i) => `
          <div class="quiz-review-item ${ans.isCorrect ? "ok" : "bad"}">
            <strong>${i + 1}. ${escapeHtml(ans.question)}</strong>
            <div style="margin-top:4px;">
              Tu respuesta: <strong>${escapeHtml(ans.chosenText)}</strong>
              ${!ans.isCorrect ? ` · Referencia: <strong>${escapeHtml(ans.correctText)}</strong>` : ""}
            </div>
            ${ans.explanation ? `<div class="muted-xs" style="margin-top:3px;">${escapeHtml(ans.explanation)}</div>` : ""}
          </div>
        `
      )
      .join("");
  }

  // Manual Quiz Editor Modal (for single-choice questions)
  function openQuizEditor(quizId) {
    const quiz = quizId ? data.quizzes.find((q) => q.id === quizId) : null;
    $("editingQuizId").value = quiz ? quiz.id : "";
    $("quizModalTitle").textContent = quiz ? "Editar quiz" : "Crear nuevo quiz manual";
    $("quizTitleInput").value = quiz ? quiz.title : "";

    const sel = $("quizSubjectSelect");
    sel.innerHTML = data.subjects.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join("");
    if (quiz?.subjectId) sel.value = quiz.subjectId;

    const list = $("quizQuestionsEditorList");
    list.innerHTML = "";
    const qs = quiz?.questions?.length
      ? quiz.questions.filter((q) => !q.type || q.type === "single")
      : [{ question: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" }];
    (qs.length ? qs : [{ question: "", options: ["", "", "", ""], correctIndex: 0, explanation: "" }]).forEach((q) =>
      appendQuizQuestionRow(q)
    );
    updateQuizEditorCount();
    openModal("quizEditorModal");
  }

  function appendQuizQuestionRow(q = {}) {
    const qId = q.id || uid("qq");
    const opts = Array.isArray(q.options) ? q.options : ["", "", "", ""];
    const correct = Number.isInteger(q.correctIndex) ? q.correctIndex : 0;

    const row = document.createElement("div");
    row.className = "card-editor-row";
    row.dataset.qId = qId;
    row.innerHTML = `
      <div class="card-editor-row-head">
        <span class="q-row-num">Pregunta</span>
        <button type="button" class="icon-btn danger remove-q-row" title="Eliminar pregunta">✕</button>
      </div>
      <input type="text" class="qz-in-question" placeholder="Escribe la pregunta..." value="${escapeHtml(q.question || "")}" style="margin-bottom:8px;" />
      <div class="muted-xs" style="margin-bottom:4px;">Marca el círculo de la opción correcta:</div>
      <div class="quiz-q-options-grid">
        ${[0, 1, 2, 3]
          .map(
            (i) => `
            <div class="quiz-q-opt-row">
              <input type="radio" name="correct-${qId}" value="${i}" ${correct === i ? "checked" : ""} />
              <input type="text" class="qz-in-opt" placeholder="Opción ${String.fromCharCode(65 + i)}" value="${escapeHtml(opts[i] || "")}" />
            </div>
          `
          )
          .join("")}
      </div>
      <input type="text" class="qz-in-exp" placeholder="Explicación breve (opcional)" value="${escapeHtml(q.explanation || "")}" />
    `;
    row.querySelector(".remove-q-row").addEventListener("click", () => {
      row.remove();
      updateQuizEditorCount();
    });
    $("quizQuestionsEditorList").appendChild(row);
    updateQuizEditorCount();
  }

  function updateQuizEditorCount() {
    const rows = $("quizQuestionsEditorList").querySelectorAll(".card-editor-row");
    $("quizQuestionsCount").textContent = rows.length;
    rows.forEach((r, idx) => (r.querySelector(".q-row-num").textContent = `Pregunta #${idx + 1}`));
  }

  function saveQuizFromModal(e) {
    e.preventDefault();
    const title = $("quizTitleInput").value.trim();
    const subjectId = $("quizSubjectSelect").value;
    if (!title) return;

    const questions = [];
    $("quizQuestionsEditorList").querySelectorAll(".card-editor-row").forEach((row) => {
      const qText = row.querySelector(".qz-in-question").value.trim();
      const rawOpts = Array.from(row.querySelectorAll(".qz-in-opt")).map((i) => i.value.trim());
      const checkedRadio = row.querySelector('input[type="radio"]:checked');
      let correctIndex = checkedRadio ? Number(checkedRadio.value) : 0;

      const nonEmpty = [];
      let mappedCorrect = 0;
      rawOpts.forEach((txt, idx) => {
        if (txt) {
          if (idx === correctIndex) mappedCorrect = nonEmpty.length;
          nonEmpty.push(txt);
        }
      });

      if (qText && nonEmpty.length >= 2) {
        questions.push({
          id: row.dataset.qId || uid("qq"),
          type: "single",
          question: qText,
          options: nonEmpty,
          correctIndex: mappedCorrect,
          explanation: row.querySelector(".qz-in-exp").value.trim(),
        });
      }
    });

    if (!questions.length) {
      toast("Añade al menos una pregunta con 2 o más opciones.", "⚠️");
      return;
    }

    const editingId = $("editingQuizId").value;
    if (editingId) {
      const quiz = data.quizzes.find((q) => q.id === editingId);
      if (quiz) {
        quiz.title = title;
        quiz.subjectId = subjectId;
        quiz.questions = questions;
      }
      toast("Quiz actualizado", "✅");
    } else {
      data.quizzes.unshift({ id: uid("quiz"), title, subjectId, noteId: null, bestScore: null, attempts: 0, questions });
      toast("¡Quiz creado!", "📝");
    }

    persist();
    closeModal("quizEditorModal");
    renderQuizzesOverview();
  }

  // ---------- POMODORO TIMER ----------
  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctxAudio = new AudioCtx();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctxAudio.createOscillator();
        const gain = ctxAudio.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctxAudio.currentTime + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.14, ctxAudio.currentTime + i * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + i * 0.14 + 0.45);
        osc.connect(gain);
        gain.connect(ctxAudio.destination);
        osc.start(ctxAudio.currentTime + i * 0.14);
        osc.stop(ctxAudio.currentTime + i * 0.14 + 0.48);
      });
    } catch (_) {}
  }

  function formatClock(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  function renderPomodoroUI() {
    const formatted = formatClock(pomo.remaining);
    $("pomoClock").textContent = formatted;
    $("topbarTimerText").textContent = formatted;
    $("sidebarPomodoroPill").textContent = formatted;

    const total = pomo.durations[pomo.mode] || 1;
    const pct = 1 - pomo.remaining / total;
    const circumference = 2 * Math.PI * 98;
    $("pomoRingProgress").style.strokeDashoffset = String(circumference * pct);

    const labels = { focus: "Tiempo de enfoque", short: "Descanso corto", long: "Descanso largo" };
    $("pomoModeLabel").textContent = labels[pomo.mode];
    $("pomoStartPauseBtn").textContent = pomo.running ? "⏸ Pausar" : "▶ Iniciar";

    $("topbarTimerChip").classList.toggle("hidden", !pomo.running);
    $("sidebarPomodoroPill").classList.toggle("hidden", !pomo.running);

    document.querySelectorAll(".pomo-mode-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.pomoMode === pomo.mode);
    });
  }

  function setPomodoroMode(mode) {
    stopPomodoro();
    pomo.mode = mode;
    pomo.remaining = pomo.durations[mode];
    renderPomodoroUI();
  }

  function stopPomodoro() {
    pomo.running = false;
    if (pomo.intervalId) {
      clearInterval(pomo.intervalId);
      pomo.intervalId = null;
    }
  }

  function togglePomodoro() {
    if (pomo.running) {
      stopPomodoro();
      renderPomodoroUI();
      return;
    }
    pomo.running = true;
    renderPomodoroUI();
    pomo.intervalId = setInterval(() => {
      if (pomo.remaining > 0) {
        pomo.remaining--;
        renderPomodoroUI();
      } else {
        stopPomodoro();
        playGentleChime();
        if (pomo.mode === "focus") {
          data.stats.pomodoroSessions = (data.stats.pomodoroSessions || 0) + 1;
          data.stats.totalXp = (data.stats.totalXp || 0) + 30;
          persist();
          toast("¡Bloque de enfoque completado! +30 XP", "🎉");
          renderPomodoroStats();
        } else {
          toast("¡Descanso terminado! Listo para volver a estudiar.", "⏰");
        }
        pomo.remaining = pomo.durations[pomo.mode];
        renderPomodoroUI();
      }
    }, 1000);
  }

  function renderPomodoroStats() {
    const totalCards = data.decks.reduce((acc, d) => acc + d.cards.length, 0);
    const masteredCards = data.decks.reduce((acc, d) => acc + d.cards.filter((c) => c.mastered).length, 0);
    $("studySummaryGrid").innerHTML = `
      <div class="summary-box">
        <div class="summary-box-val">${data.stats.totalXp || 0}</div>
        <div class="summary-box-lbl">XP acumulados</div>
      </div>
      <div class="summary-box">
        <div class="summary-box-val">${masteredCards}/${totalCards}</div>
        <div class="summary-box-lbl">Flashcards dominadas</div>
      </div>
      <div class="summary-box">
        <div class="summary-box-val">${data.stats.quizzesCompleted || 0}</div>
        <div class="summary-box-lbl">Quizzes completados</div>
      </div>
      <div class="summary-box">
        <div class="summary-box-val">${data.stats.pomodoroSessions || 0}</div>
        <div class="summary-box-lbl">Sesiones Pomodoro</div>
      </div>
    `;
    $("pomoSessionGoal").value = data.stats.lastSessionGoal || "";
  }

  // ========================================================================
  // QUICK ADD SUBJECT / FOLDER, AI SETTINGS & BACKUP
  // ========================================================================

  function openQuickEntityModal(type, onCreated = null) {
    ui.quickEntityOnCreated = onCreated;
    ui.quickEntityColor = ENTITY_COLORS[0];
    $("quickEntityType").value = type;
    $("quickEntityName").value = "";
    $("quickEntityTitle").textContent = type === "subject" ? "Nueva materia" : "Nueva carpeta";
    $("quickEntityName").placeholder = type === "subject" ? "Ej. Química, Economía..." : "Ej. Examen final, Semestre 2...";
    $("quickEntityColorGroup").classList.toggle("hidden", type !== "subject");
    if (type === "subject") renderQuickEntityColors();
    openModal("quickEntityModal");
    setTimeout(() => $("quickEntityName").focus(), 60);
  }

  function renderQuickEntityColors() {
    $("quickEntityColors").innerHTML = ENTITY_COLORS.map(
      (c) => `<button type="button" class="color-swatch ${ui.quickEntityColor === c ? "selected" : ""}" data-ecolor="${c}" style="background:${c}"></button>`
    ).join("");
    $("quickEntityColors").querySelectorAll(".color-swatch").forEach((b) => {
      b.addEventListener("click", () => {
        ui.quickEntityColor = b.dataset.ecolor;
        renderQuickEntityColors();
      });
    });
  }

  function saveQuickEntity(e) {
    e.preventDefault();
    const type = $("quickEntityType").value;
    const name = $("quickEntityName").value.trim();
    if (!name) return;

    let createdId = null;
    if (type === "subject") {
      createdId = uid("subj");
      data.subjects.push({ id: createdId, name, color: ui.quickEntityColor });
      toast(`Materia "${name}" creada`, "🏷️");
    } else {
      createdId = uid("fold");
      data.folders.push({ id: createdId, name, icon: "📁" });
      toast(`Carpeta "${name}" creada`, "📁");
    }

    persist();
    closeModal("quickEntityModal");
    populateEditorSelects();
    renderFeedView();
    if (ui.quickEntityOnCreated) {
      ui.quickEntityOnCreated(createdId);
      ui.quickEntityOnCreated = null;
    }
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `knowspace-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Copia de seguridad descargada", "💾");
  }

  async function importBackup(file) {
    if (!file) return;
    try {
      const text = await Storage.readFileAsText(file);
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.notes) || !Array.isArray(parsed.subjects)) throw new Error("Formato inválido");
      data = {
        version: 1,
        subjects: parsed.subjects,
        folders: parsed.folders || [],
        notes: parsed.notes,
        decks: parsed.decks || [],
        quizzes: parsed.quizzes || [],
        paths: parsed.paths || [],
        audios: parsed.audios || [],
        stats: parsed.stats || { pomodoroSessions: 0, quizzesCompleted: 0, lastSessionGoal: "", totalXp: 0, streak: 1, gameScores: {} },
      };
      persist();
      closeModal("backupModal");
      navigate("feed");
      toast("¡Respaldo importado con éxito!", "✅");
    } catch (_) {
      toast("El archivo JSON no es un respaldo válido de KnowSpace.", "⚠️");
    }
  }

  // ========================================================================
  // EVENT BINDINGS & INIT
  // ========================================================================

  function bindEvents() {
    $("themeToggleBtn").addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      applyTheme(current === "dark" ? "light" : "dark");
    });

    // AI Settings Modal (Best Gemini Model + Live Connection Test)
    function openAiSettingsModal() {
      $("geminiApiKeyInput").value = AI.getApiKey();
      const modelSel = $("geminiModelSelect");
      if (modelSel) modelSel.value = AI.getPreferredModel();
      const resEl = $("aiTestResult");
      if (resEl) resEl.textContent = AI.getApiKey() ? `Activo: ${AI.getActiveModelName()}` : "Modo local activo";
      openModal("aiSettingsModal");
    }

    $("aiSettingsModalBtn").addEventListener("click", openAiSettingsModal);

    $("testGeminiBtn")?.addEventListener("click", async () => {
      const key = $("geminiApiKeyInput").value.trim();
      const btn = $("testGeminiBtn");
      const resEl = $("aiTestResult");
      btn.disabled = true;
      resEl.textContent = "Probando conexión con Gemini...";
      const test = await AI.testGeminiConnection(key);
      btn.disabled = false;
      if (test.ok) {
        resEl.textContent = `✅ ${test.message}`;
        resEl.style.color = "var(--success)";
        if (test.models?.length) {
          const sel = $("geminiModelSelect");
          const cur = sel.value;
          sel.innerHTML =
            `<option value="auto">✨ Automático — Mejor disponible (${escapeHtml(test.activeModel)})</option>` +
            test.models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("");
          if (Array.from(sel.options).some((o) => o.value === cur)) sel.value = cur;
        }
        updateAiStatusBadge();
        Extras.updateChatEngineBadge();
        Extras.populateVoiceChoices();
      } else {
        resEl.textContent = `❌ ${test.message}`;
        resEl.style.color = "var(--danger)";
      }
    });

    $("aiSettingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      AI.setApiKey($("geminiApiKeyInput").value);
      AI.setPreferredModel($("geminiModelSelect")?.value || "auto");
      updateAiStatusBadge();
      Extras.updateChatEngineBadge();
      Extras.populateVoiceChoices();
      closeModal("aiSettingsModal");
      toast(AI.getApiKey() ? `Gemini IA listo (${AI.getActiveModelName()})` : "Modo 100% local activado", "✨");
      // Auto-transcribe pending uploaded image immediately after connecting Gemini!
      if (AI.getApiKey() && ui.pendingVisionAtt) {
        const pending = ui.pendingVisionAtt;
        ui.pendingVisionAtt = null;
        runImageOcrAnalysis(pending.id, pending.name, false);
      }
    });
    $("clearApiKeyBtn").addEventListener("click", () => {
      AI.setApiKey("");
      AI.setPreferredModel("auto");
      $("geminiApiKeyInput").value = "";
      updateAiStatusBadge();
      Extras.updateChatEngineBadge();
      Extras.populateVoiceChoices();
      closeModal("aiSettingsModal");
      toast("Usando motor local", "✓");
    });

    // Mobile sidebar
    $("openSidebarBtn").addEventListener("click", () => $("sidebar").classList.add("open"));
    $("closeSidebarBtn").addEventListener("click", () => $("sidebar").classList.remove("open"));
    $("sidebarBackdrop").addEventListener("click", () => $("sidebar").classList.remove("open"));

    // Navigation
    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigate(el.dataset.nav, { studyTab: el.dataset.studyTab });
      });
    });

    $("sidebarCreateBtn").addEventListener("click", () => navigate("create"));
    $("topbarCreateBtn").addEventListener("click", () => navigate("create"));
    $("emptyCreateBtn").addEventListener("click", () => navigate("create"));
    $("topbarTimerChip").addEventListener("click", () => navigate("study", { studyTab: "pomodoro" }));

    // Global Search
    const searchInput = $("globalSearchInput");
    searchInput.addEventListener("input", () => {
      ui.search = searchInput.value;
      $("clearSearchBtn").classList.toggle("hidden", !ui.search);
      if (ui.view !== "feed" && ui.view !== "favorites") navigate("feed");
      else renderFeedView();
    });

    $("clearSearchBtn").addEventListener("click", () => {
      searchInput.value = "";
      ui.search = "";
      $("clearSearchBtn").classList.add("hidden");
      renderFeedView();
      searchInput.focus();
    });

    // Feed Filters
    $("clearFolderFilterBtn").addEventListener("click", () => {
      ui.folderFilter = null;
      renderFeedView();
      renderSidebarFolders();
    });

    $("filterAttachmentsOnly").addEventListener("change", (e) => {
      ui.attachmentsOnly = e.target.checked;
      renderFeedView();
    });

    $("sortNotesSelect").addEventListener("change", (e) => {
      ui.sortBy = e.target.value;
      renderFeedView();
    });

    document.querySelectorAll(".view-switch-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        ui.layout = btn.dataset.layout;
        document.querySelectorAll(".view-switch-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderFeedView();
      });
    });

    $("resetFiltersBtn").addEventListener("click", () => {
      ui.search = "";
      ui.subjectFilter = "all";
      ui.folderFilter = null;
      ui.attachmentsOnly = false;
      searchInput.value = "";
      $("clearSearchBtn").classList.add("hidden");
      $("filterAttachmentsOnly").checked = false;
      if (ui.view === "favorites") ui.view = "feed";
      renderFeedView();
      renderSidebarFolders();
    });

    // Quick Add Subject / Folder
    $("addSubjectQuickBtn").addEventListener("click", () => openQuickEntityModal("subject"));
    $("addFolderQuickBtn").addEventListener("click", () => openQuickEntityModal("folder"));
    $("inlineAddSubjectBtn").addEventListener("click", () =>
      openQuickEntityModal("subject", (id) => ($("noteSubjectSelect").value = id))
    );
    $("inlineAddFolderBtn").addEventListener("click", () =>
      openQuickEntityModal("folder", (id) => ($("noteFolderSelect").value = id))
    );
    $("quickEntityForm").addEventListener("submit", saveQuickEntity);

    // Note Reader Modal Actions + Quick Study Launchers
    $("readerFavBtn").addEventListener("click", () => ui.readingNoteId && toggleFavorite(ui.readingNoteId));
    $("readerEditBtn").addEventListener("click", () => {
      const id = ui.readingNoteId;
      closeModal("noteReaderModal");
      if (id) loadNoteIntoEditor(id);
    });
    $("readerDeleteBtn").addEventListener("click", () => ui.readingNoteId && deleteNote(ui.readingNoteId));
    $("readerPrintBtn").addEventListener("click", () => window.print());

    $("readerStudioBtn")?.addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      navigate("study", { studyTab: "studio", noteId });
    });
    $("readerChatBtn")?.addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      navigate("chat", { noteId });
    });
    $("readerPathBtn").addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      navigate("study", { studyTab: "path", noteId });
    });
    $("readerAutoQuizBtn").addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      openAutoQuizModal(noteId);
    });
    $("readerPlayGameBtn").addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      navigate("study", { studyTab: "games", noteId });
    });
    $("readerAudioBtn").addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      navigate("study", { studyTab: "audio", noteId });
    });
    $("readerStudyFcBtn").addEventListener("click", () => {
      const noteId = ui.readingNoteId;
      closeModal("noteReaderModal");
      const linked = data.decks.find((d) => d.noteId === noteId);
      if (linked) {
        navigate("study", { studyTab: "flashcards" });
        startFlashcardSession(linked.id);
      } else {
        openAutoGenModal(noteId);
      }
    });

    // Note Editor
    $("saveNoteBtn").addEventListener("click", saveCurrentNote);
    $("noteForm").addEventListener("submit", (e) => {
      e.preventDefault();
      saveCurrentNote();
    });
    $("cancelEditBtn").addEventListener("click", () => navigate("feed"));
    $("noteContentInput").addEventListener("input", updateLivePreview);

    document.querySelectorAll(".md-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyMarkdownToolbar(btn.dataset.md));
    });

    document.querySelectorAll(".mode-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".mode-tab").forEach((t) => t.classList.toggle("active", t === tab));
        const panes = $("editorPanes");
        panes.classList.remove("mode-split", "mode-write", "mode-preview");
        panes.classList.add(`mode-${tab.dataset.editorMode}`);
      });
    });

    // NotebookLM-Style Source Hub (Image 2): Web Research, URL/YouTube, Books, Copied Text, Drive
    function applyImportedSourceToEditor(res) {
      if (!res) return;
      if (res.title && !$("noteTitleInput").value.trim()) $("noteTitleInput").value = res.title;
      if (res.summary && !$("noteSummaryInput").value.trim()) $("noteSummaryInput").value = res.summary;
      if (res.tags?.length && !$("noteTagsInput").value.trim()) $("noteTagsInput").value = res.tags.join(", ");
      const ta = $("noteContentInput");
      ta.value = ta.value.trim() ? `${ta.value.trim()}\n\n${res.markdown}` : res.markdown;
      updateLivePreview();
      toast(`Fuente importada: "${res.title || "Apunte"}"`, "✨");
    }

    async function runWebResearch() {
      const q = $("webResearchInput").value.trim();
      if (!q) {
        toast("Escribe un tema para buscar fuentes en la Web.", "🔍");
        $("webResearchInput").focus();
        return;
      }
      const scope = $("webResearchScope").value;
      const mode = $("webResearchMode").value;
      const btn = $("webResearchGoBtn");
      const status = $("sourceHubStatus");
      btn.disabled = true;
      btn.textContent = "⏳";
      status.classList.remove("hidden");
      status.textContent = `Investigando "${q}" (${mode === "deep" ? "Deep Research" : "Fast Research"})...`;

      try {
        const res = await AI.researchWebTopic({ query: q, scope, mode });
        applyImportedSourceToEditor(res);
        $("webResearchInput").value = "";
        status.textContent = `✅ Fuente añadida al editor: "${res.title}"`;
      } catch (err) {
        status.textContent = `⚠️ ${err.message || "No se pudo investigar ese tema"}`;
        toast(err.message || "No se pudo investigar ese tema", "⚠️");
      } finally {
        btn.disabled = false;
        btn.textContent = "→";
      }
    }

    $("webResearchGoBtn")?.addEventListener("click", runWebResearch);
    $("webResearchInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); runWebResearch(); }
    });

    function openSourceImportModal(kind) {
      $("sourceImportKind").value = kind;
      $("srcFieldUrl").classList.toggle("hidden", kind !== "url" && kind !== "drive");
      $("srcFieldBook").classList.toggle("hidden", kind !== "book");
      $("srcFieldPaste").classList.toggle("hidden", kind !== "paste");

      const titles = {
        url: "🔗 Importar Sitio Web o Video de YouTube",
        drive: "☁️ Importar enlace público de Drive / Documento",
        book: "📖 Crear apuntes desde Libro de texto",
        paste: "📋 Pegar y organizar texto copiado",
      };
      $("sourceImportModalTitle").textContent = titles[kind] || "Importar fuente";
      $("srcUrlInput").value = "";
      $("srcBookTitleInput").value = "";
      $("srcBookChapterInput").value = "";
      $("srcPasteTitleInput").value = "";
      $("srcPasteTextInput").value = "";
      openModal("sourceImportModal");
    }

    $("srcUploadBtn")?.addEventListener("click", () => $("fileUploadInput").click());
    $("srcWebUrlBtn")?.addEventListener("click", () => openSourceImportModal("url"));
    $("srcDriveBtn")?.addEventListener("click", () => openSourceImportModal("drive"));
    $("srcBookBtn")?.addEventListener("click", () => openSourceImportModal("book"));
    $("srcPasteBtn")?.addEventListener("click", () => openSourceImportModal("paste"));

    $("sourceImportForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const kind = $("sourceImportKind").value;
      const btn = $("sourceImportSubmitBtn");
      btn.disabled = true;
      btn.textContent = "⏳ Procesando fuente...";
      try {
        let res = null;
        if (kind === "url" || kind === "drive") {
          res = await AI.importFromUrl($("srcUrlInput").value);
        } else if (kind === "book") {
          res = await AI.importFromTextbook({
            bookTitle: $("srcBookTitleInput").value,
            chapter: $("srcBookChapterInput").value,
          });
        } else if (kind === "paste") {
          res = await AI.formatPastedText($("srcPasteTextInput").value, $("srcPasteTitleInput").value);
        }
        applyImportedSourceToEditor(res);
        closeModal("sourceImportModal");
      } catch (err) {
        toast(err.message || "Error al importar la fuente", "⚠️");
      } finally {
        btn.disabled = false;
        btn.textContent = "✨ Importar a mis apuntes";
      }
    });

    // File Upload Dropzone
    const dropzone = $("fileDropzone");
    const fileInput = $("fileUploadInput");
    $("browseFilesBtn").addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("click", (e) => {
      if (e.target.closest("#browseFilesBtn")) return;
      fileInput.click();
    });
    fileInput.addEventListener("change", (e) => handleFilesSelected(e.target.files));
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("drag-over");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
      handleFilesSelected(e.dataTransfer.files);
    });

    // Study Tabs
    document.querySelectorAll(".study-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchStudyTab(tab.dataset.studyTab));
    });

    // Flashcards Events
    $("fcSubjectFilter").addEventListener("change", renderDecksOverview);
    $("newDeckBtn").addEventListener("click", () => openDeckEditor(null));
    $("autoGenDeckBtn").addEventListener("click", () => openAutoGenModal());
    $("autoGenNoteSelect").addEventListener("change", updateAutoGenPreview);
    $("confirmAutoGenBtn").addEventListener("click", confirmAutoGenerateDeck);
    $("addCardRowBtn").addEventListener("click", () => appendCardEditorRow());
    $("deckEditorForm").addEventListener("submit", saveDeckFromModal);

    $("exitFcPlayerBtn").addEventListener("click", renderDecksOverview);
    $("fcDoneBackBtn").addEventListener("click", renderDecksOverview);
    $("fcRestartBtn").addEventListener("click", () => startFlashcardSession(ui.fcDeckId));
    $("fcShuffleBtn").addEventListener("click", () => startFlashcardSession(ui.fcDeckId, true));
    $("fcOnlyReviewToggle").addEventListener("change", () => startFlashcardSession(ui.fcDeckId));
    $("flashcardCard").addEventListener("click", flipActiveCard);
    $("fcNeedReviewBtn").addEventListener("click", () => rateCurrentCard(false));
    $("fcMasteredBtn").addEventListener("click", () => rateCurrentCard(true));
    $("fcPrevBtn").addEventListener("click", () => {
      if (ui.fcIndex > 0) { ui.fcIndex--; renderActiveFlashcard(); }
    });
    $("fcNextBtn").addEventListener("click", () => {
      if (ui.fcIndex < ui.fcQueue.length) { ui.fcIndex++; renderActiveFlashcard(); }
    });

    // Quizzes & Auto-Quiz Events
    $("quizSubjectFilter").addEventListener("change", renderQuizzesOverview);
    $("autoGenQuizBtn").addEventListener("click", () => openAutoQuizModal());
    $("autoQuizCountInput").addEventListener("input", (e) => ($("autoQuizCountVal").textContent = e.target.value));
    $("autoQuizForm").addEventListener("submit", handleGenerateAutoQuiz);
    $("newQuizBtn").addEventListener("click", () => openQuizEditor(null));
    $("addQuizQuestionBtn").addEventListener("click", () => appendQuizQuestionRow());
    $("quizEditorForm").addEventListener("submit", saveQuizFromModal);
    $("exitQuizPlayerBtn").addEventListener("click", renderQuizzesOverview);
    $("quizFinishBackBtn").addEventListener("click", renderQuizzesOverview);
    $("quizRetryBtn").addEventListener("click", () => startQuiz(ui.quizId));
    $("quizNextQuestionBtn").addEventListener("click", () => {
      ui.quizIndex++;
      renderQuizQuestion();
    });

    // Pomodoro Events
    document.querySelectorAll(".pomo-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => setPomodoroMode(btn.dataset.pomoMode));
    });
    $("pomoStartPauseBtn").addEventListener("click", togglePomodoro);
    $("pomoResetBtn").addEventListener("click", () => {
      stopPomodoro();
      pomo.remaining = pomo.durations[pomo.mode];
      renderPomodoroUI();
    });

    const syncPomoInputs = () => {
      const f = Math.max(1, Math.min(120, Number($("pomoFocusMin").value) || 25));
      const s = Math.max(1, Math.min(30, Number($("pomoShortMin").value) || 5));
      const l = Math.max(5, Math.min(60, Number($("pomoLongMin").value) || 15));
      pomo.durations = { focus: f * 60, short: s * 60, long: l * 60 };
      if (!pomo.running) {
        pomo.remaining = pomo.durations[pomo.mode];
        renderPomodoroUI();
      }
    };
    $("pomoFocusMin").addEventListener("change", syncPomoInputs);
    $("pomoShortMin").addEventListener("change", syncPomoInputs);
    $("pomoLongMin").addEventListener("change", syncPomoInputs);
    $("pomoSessionGoal").addEventListener("input", (e) => {
      data.stats.lastSessionGoal = e.target.value;
      Storage.saveData(data);
    });

    // Backup Modal
    $("backupModalBtn").addEventListener("click", () => openModal("backupModal"));
    $("exportDataBtn").addEventListener("click", exportBackup);
    $("importDataInput").addEventListener("change", (e) => {
      importBackup(e.target.files[0]);
      e.target.value = "";
    });
    $("restoreSeedBtn").addEventListener("click", () => {
      if (!confirm("¿Restaurar los apuntes, mazos y quizzes de ejemplo?")) return;
      data = createSeedData();
      data.paths = [];
      data.audios = [];
      persist();
      closeModal("backupModal");
      navigate("feed");
      toast("Datos de ejemplo restaurados", "✨");
    });

    // Modals close
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll(".modal-overlay").forEach((overlay) => {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (e) => {
      const isTyping = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
      if (e.key === "Escape") {
        const openModals = Array.from(document.querySelectorAll(".modal-overlay:not(.hidden)"));
        if (openModals.length) closeModal(openModals[openModals.length - 1].id);
        return;
      }
      if (e.key === "/" && !isTyping) {
        e.preventDefault();
        $("globalSearchInput").focus();
        return;
      }
      const fcActive =
        ui.view === "study" &&
        ui.studyTab === "flashcards" &&
        !$("flashcardsPlayer").classList.contains("hidden") &&
        $("fcCompletionCard").classList.contains("hidden") &&
        !isTyping;
      if (fcActive) {
        if (e.code === "Space") { e.preventDefault(); flipActiveCard(); }
        else if (e.key === "1") rateCurrentCard(false);
        else if (e.key === "2") rateCurrentCard(true);
        else if (e.key === "ArrowLeft" && ui.fcIndex > 0) { ui.fcIndex--; renderActiveFlashcard(); }
        else if (e.key === "ArrowRight" && ui.fcIndex < ui.fcQueue.length) { ui.fcIndex++; renderActiveFlashcard(); }
      }
    });
  }

  function init() {
    applyTheme(Storage.loadTheme());
    updateAiStatusBadge();
    const saveTextAsNoteFn = ({ title, subjectId, content }) => {
      const now = Date.now();
      data.notes.unshift({
        id: uid("note"),
        title,
        subjectId: subjectId || data.subjects[0]?.id || "",
        folderId: null,
        summary: stripMarkdown(content).slice(0, 120),
        tags: ["studio-ia"],
        content,
        coverColor: "violet",
        attachments: [],
        coverAttachmentId: null,
        favorite: false,
        createdAt: now,
        updatedAt: now,
      });
      persist();
      toast(`Guardado en tus apuntes: "${title}"`, "💾");
    };

    if (Studio) {
      Studio.init({
        getData: () => data,
        getSubject,
        toast,
        navigate,
        saveTextAsNote: saveTextAsNoteFn,
        openAutoQuizForNote: (noteId) => openAutoQuizModal(noteId),
        openFlashcardsForNote: (noteId) => {
          const linked = data.decks.find((d) => d.noteId === noteId);
          if (linked) {
            navigate("study", { studyTab: "flashcards" });
            startFlashcardSession(linked.id);
          } else {
            openAutoGenModal(noteId);
          }
        },
      });
    }

    Extras.init({
      getData: () => data,
      persist,
      toast,
      getSubject,
      navigate,
      openAiSettings: () => $("aiSettingsModalBtn").click(),
      playQuizById: (quizId) => {
        navigate("study", { studyTab: "quizzes" });
        startQuiz(quizId);
      },
      saveTextAsNote: saveTextAsNoteFn,
    });
    bindEvents();
    updateSidebarBadges();
    renderPomodoroUI();
    // PWA Install prompt + Service Worker registration (Offline + Auto-Updates)
    let deferredInstallPrompt = null;
    const installBtn = $("installAppBtn");
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (isStandalone && installBtn) installBtn.classList.add("hidden");

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBtn) installBtn.classList.remove("hidden");
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      if (installBtn) installBtn.classList.add("hidden");
      toast("¡KnowSpace instalada como App!", "📲");
    });

    installBtn?.addEventListener("click", async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (choice?.outcome === "accepted") toast("Instalando KnowSpace...", "📲");
      } else {
        openModal("installAppModal");
      }
    });

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker
        .register("./sw.js")
        .then((reg) => {
          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener("statechange", () => {
              if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                toast("🔄 Nueva actualización descargada. Recarga para ver los cambios.", "✨");
              }
            });
          });
        })
        .catch(() => {});
    }

    // Check GitHub Releases for Automatic App Updates (for standalone Android APK & web)
    $("dismissUpdateBannerBtn")?.addEventListener("click", () => {
      $("appUpdateBanner")?.classList.add("hidden");
    });

    (async function checkGitHubAppUpdate() {
      try {
        const vr = await fetch("./version.json", { cache: "no-store" });
        if (!vr.ok) return;
        const localMeta = await vr.json();
        let repo = localMeta.repo || "";
        if (!repo && location.hostname.endsWith(".github.io")) {
          const owner = location.hostname.replace(".github.io", "");
          const seg = location.pathname.split("/").filter(Boolean)[0] || "";
          if (owner && seg) repo = `${owner}/${seg}`;
        }
        if (!repo) return;

        const relRes = await fetch(`https://api.github.com/repos/${repo}/releases/latest`);
        if (!relRes.ok) return;
        const rel = await relRes.json();
        const latestVer = String(rel.tag_name || "").replace(/^v/i, "");
        const currentVer = String(localMeta.version || "1.0.0").replace(/^v/i, "");
        if (!latestVer || latestVer === currentVer) return;

        // Compare semantic versions (a > b)
        const toNums = (s) => s.split(".").map((n) => parseInt(n, 10) || 0);
        const a = toNums(latestVer);
        const b = toNums(currentVer);
        const isNewer = a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])));
        if (!isNewer) return;

        const apkAsset = (rel.assets || []).find((x) => x.name.toLowerCase().endsWith(".apk"));
        const banner = $("appUpdateBanner");
        if (banner && (localMeta.isNativeBundle || apkAsset)) {
          $("appUpdateTitle").textContent = `🚀 Nueva actualización v${latestVer} disponible`;
          $("appUpdateDesc").textContent = localMeta.isNativeBundle
            ? `Tu app tiene v${currentVer}. Toca Actualizar para instalar la nueva versión.`
            : `Ya está lista la nueva App Android (.apk) v${latestVer} en GitHub Releases.`;
          $("appUpdateDownloadLink").href = apkAsset ? apkAsset.browser_download_url : `https://github.com/${repo}/releases/latest`;
          banner.classList.remove("hidden");
        }
      } catch (_) {}
    })();

    // Handle App Shortcut query params (?view=create | studio | chat)
    const params = new URLSearchParams(location.search);
    const startView = params.get("view");
    if (startView === "create") navigate("create");
    else if (startView === "chat") navigate("chat");
    else if (startView === "studio") navigate("study", { studyTab: "studio" });
    else navigate("feed");
  }

  document.addEventListener("DOMContentLoaded", init);
})();

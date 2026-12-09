/* ==========================================================================
   KnowSpace — NotebookLM-Style Studio Formats Engine (Image 1)
   Interactive: Presentación, Resumen de Vídeo Narrado, Mapa Mental SVG,
   Informes (4 formatos), Infografía + quick launch to Audio, Flashcards & Quiz
   ========================================================================== */

(function (global) {
  "use strict";

  const { escapeHtml, renderMarkdown } = window.KnowMarkdown;
  const AI = window.KnowAI;

  let ctx = null;
  const $ = (id) => document.getElementById(id);

  const BRANCH_COLORS = ["#6c5ce7", "#10b981", "#f59e0b", "#ec4899", "#06b6d4", "#3b82f6"];

  const state = {
    noteId: "",
    activeFormat: null, // 'presentation' | 'video' | 'mindmap' | 'report' | 'infographic'
    slides: [],
    slideIdx: 0,
    videoScenes: [],
    videoIdx: 0,
    videoPlaying: false,
    videoAudioEl: null,
    videoToken: 0,
    reportType: "guide",
  };

  function stopVideoPlayback() {
    state.videoToken++;
    state.videoPlaying = false;
    if (state.videoAudioEl) {
      state.videoAudioEl.onended = null;
      state.videoAudioEl.pause();
      try { state.videoAudioEl.currentTime = 0; } catch (_) {}
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    const btn = $("studioVideoPlayBtn");
    if (btn) btn.textContent = "▶ Reproducir vídeo";
  }

  function renderStudioHub(preselectNoteId = null) {
    stopVideoPlayback();
    const data = ctx.getData();
    const sel = $("studioNoteSelect");
    if (!sel) return;

    const prev = state.noteId || sel.value;
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(ctx.getSubject(n.subjectId).name)})</option>`)
      .join("");

    if (preselectNoteId && data.notes.some((n) => n.id === preselectNoteId)) {
      sel.value = preselectNoteId;
      state.noteId = preselectNoteId;
    } else if (prev && data.notes.some((n) => n.id === prev)) {
      sel.value = prev;
      state.noteId = prev;
    } else if (data.notes[0]) {
      sel.value = data.notes[0].id;
      state.noteId = data.notes[0].id;
    }
  }

  function getSelectedNote() {
    const data = ctx.getData();
    const id = $("studioNoteSelect")?.value || state.noteId;
    return data.notes.find((n) => n.id === id) || data.notes[0] || null;
  }

  function openStudioFormat(format, preselectNoteId = null) {
    if (preselectNoteId) {
      state.noteId = preselectNoteId;
      if ($("studioNoteSelect")) $("studioNoteSelect").value = preselectNoteId;
    }
    const note = getSelectedNote();
    if (!note) {
      ctx.toast("Primero crea o selecciona un apunte.", "⚠️");
      return;
    }

    // Direct shortcuts to existing dedicated panels
    if (format === "audio") {
      ctx.navigate("study", { studyTab: "audio", noteId: note.id });
      return;
    }
    if (format === "flashcards") {
      ctx.openFlashcardsForNote(note.id);
      return;
    }
    if (format === "quiz") {
      ctx.openAutoQuizForNote(note.id);
      return;
    }

    stopVideoPlayback();
    state.activeFormat = format;
    const workspace = $("studioOutputStage");
    workspace.classList.remove("hidden");

    // Highlight active Studio pill
    document.querySelectorAll(".studio-format-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.studioFormat === format);
    });

    const kb = AI.extractKnowledge(note);
    if (format === "presentation") renderPresentation(note, kb, workspace);
    else if (format === "video") renderVideoSummary(note, kb, workspace);
    else if (format === "mindmap") renderMindMap(note, kb, workspace);
    else if (format === "report") renderReport(note, kb, workspace);
    else if (format === "infographic") renderInfographic(note, kb, workspace);

    workspace.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ========================================================================
  // FORMAT 1: PRESENTACIÓN INTERACTIVA (SLIDE DECK)
  // ========================================================================
  function buildSlidesFromNote(note, kb) {
    const subj = ctx.getSubject(note.subjectId);
    const slides = [
      {
        kind: "cover",
        kicker: subj.name,
        title: note.title,
        subtitle: note.summary || kb.summary || "Presentación de estudio generada desde tus apuntes",
        accent: subj.color,
      },
    ];

    kb.sections.slice(0, 6).forEach((sec, idx) => {
      slides.push({
        kind: "content",
        kicker: `Sección ${idx + 1} · ${subj.name}`,
        title: sec.title,
        bullets: sec.points.slice(0, 5),
        accent: BRANCH_COLORS[idx % BRANCH_COLORS.length],
      });
    });

    if (kb.concepts.length) {
      slides.push({
        kind: "summary",
        kicker: "Cierre y Claves de Examen",
        title: "Lo que NO puedes olvidar",
        concepts: kb.concepts.slice(0, 4),
        accent: "#5b4cff",
      });
    }
    return slides;
  }

  function renderPresentation(note, kb, host) {
    state.slides = buildSlidesFromNote(note, kb);
    state.slideIdx = 0;

    host.innerHTML = `
      <div class="studio-viewer-head">
        <div>
          <span class="q-type-badge">🖥️ Presentación Interactiva</span>
          <h3 style="margin:2px 0 0;">${escapeHtml(note.title)}</h3>
        </div>
        <div class="studio-viewer-actions">
          <span class="muted-sm" id="slideCounterLabel">1 / ${state.slides.length}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="slidePrevBtn">← Anterior</button>
          <button type="button" class="btn btn-primary btn-sm" id="slideNextBtn">Siguiente →</button>
          <button type="button" class="btn btn-ghost btn-sm" id="slideFullscreenBtn" title="Pantalla completa">⛶</button>
        </div>
      </div>
      <div class="slide-deck-frame" id="slideDeckFrame"></div>
      <div class="slide-thumbs-strip" id="slideThumbsStrip"></div>
    `;

    function drawSlide() {
      const s = state.slides[state.slideIdx];
      const frame = $("slideDeckFrame");
      $("slideCounterLabel").textContent = `${state.slideIdx + 1} / ${state.slides.length}`;
      $("slidePrevBtn").disabled = state.slideIdx === 0;
      $("slideNextBtn").disabled = state.slideIdx === state.slides.length - 1;

      if (s.kind === "cover") {
        frame.innerHTML = `
          <div class="slide-canvas slide-cover" style="--slide-accent:${escapeHtml(s.accent)};">
            <span class="slide-kicker">${escapeHtml(s.kicker)}</span>
            <h1>${escapeHtml(s.title)}</h1>
            <p>${escapeHtml(s.subtitle)}</p>
            <div class="slide-brand-foot">KnowSpace Studio · ${state.slides.length} diapositivas</div>
          </div>
        `;
      } else if (s.kind === "summary") {
        frame.innerHTML = `
          <div class="slide-canvas slide-summary" style="--slide-accent:${escapeHtml(s.accent)};">
            <span class="slide-kicker">${escapeHtml(s.kicker)}</span>
            <h2>${escapeHtml(s.title)}</h2>
            <div class="slide-key-grid">
              ${s.concepts
                .map(
                  (c) => `
                  <div class="slide-key-box">
                    <strong>${escapeHtml(c.term)}</strong>
                    <span>${escapeHtml(c.definition.slice(0, 120))}</span>
                  </div>
                `
                )
                .join("")}
            </div>
          </div>
        `;
      } else {
        frame.innerHTML = `
          <div class="slide-canvas slide-content" style="--slide-accent:${escapeHtml(s.accent)};">
            <span class="slide-kicker">${escapeHtml(s.kicker)}</span>
            <h2>${escapeHtml(s.title)}</h2>
            <ul class="slide-bullets">
              ${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
            </ul>
          </div>
        `;
      }

      $("slideThumbsStrip").innerHTML = state.slides
        .map(
          (sl, i) => `
            <button type="button" class="slide-thumb ${i === state.slideIdx ? "active" : ""}" data-sidx="${i}">
              <span>${i + 1}.</span> ${escapeHtml(sl.title.slice(0, 26))}
            </button>
          `
        )
        .join("");

      $("slideThumbsStrip").querySelectorAll(".slide-thumb").forEach((b) => {
        b.addEventListener("click", () => {
          state.slideIdx = Number(b.dataset.sidx);
          drawSlide();
        });
      });
    }

    $("slidePrevBtn").addEventListener("click", () => {
      if (state.slideIdx > 0) { state.slideIdx--; drawSlide(); }
    });
    $("slideNextBtn").addEventListener("click", () => {
      if (state.slideIdx < state.slides.length - 1) { state.slideIdx++; drawSlide(); }
    });
    $("slideFullscreenBtn").addEventListener("click", () => {
      const el = $("slideDeckFrame");
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    });

    drawSlide();
  }

  // ========================================================================
  // FORMAT 2: RESUMEN DE VÍDEO NARRADO (ANIMATED EXPLAINER STORYBOARD)
  // ========================================================================
  function buildVideoScenes(note, kb) {
    const emojis = ["🎯", "🔬", "⚡", "🧠", "📌", "🏆"];
    const scenes = [
      {
        emoji: "🎬",
        kicker: "Resumen de Vídeo · Intro",
        headline: note.title,
        points: [note.summary || "Descubre todos los puntos clave de este tema en pocos minutos."],
        narration: `Bienvenido al resumen en vídeo de ${note.title}. ${note.summary || "Vamos a repasar los puntos esenciales de forma visual y rápida."}`,
        color: "#6c5ce7",
      },
    ];

    kb.sections.slice(0, 5).forEach((sec, i) => {
      const pts = sec.points.slice(0, 3);
      if (!pts.length) return;
      scenes.push({
        emoji: emojis[i % emojis.length],
        kicker: `Escena ${i + 1} · ${sec.title}`,
        headline: sec.title,
        points: pts,
        narration: `${sec.title}. ${pts.map((p) => p.replace(/\.+$/, "")).join(". ")}.`,
        color: BRANCH_COLORS[i % BRANCH_COLORS.length],
      });
    });

    scenes.push({
      emoji: "🏆",
      kicker: "Conclusión",
      headline: "¡Tema dominado!",
      points: kb.concepts.slice(0, 3).map((c) => `${c.term}: ${c.definition.slice(0, 80)}`),
      narration: `Y con esto terminas el resumen de vídeo de ${note.title}. ¡Ahora estás listo para ponerte a prueba en un cuestionario!`,
      color: "#10b981",
    });

    return scenes;
  }

  function renderVideoSummary(note, kb, host) {
    state.videoScenes = buildVideoScenes(note, kb);
    state.videoIdx = 0;

    host.innerHTML = `
      <div class="studio-viewer-head">
        <div>
          <span class="q-type-badge" style="color:#10b981;background:var(--success-soft);">🎬 Resumen de Vídeo Narrado</span>
          <h3 style="margin:2px 0 0;">${escapeHtml(note.title)}</h3>
        </div>
        <div class="studio-viewer-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="studioVideoPrevBtn">⏮</button>
          <button type="button" class="btn btn-primary btn-sm" id="studioVideoPlayBtn">▶ Reproducir vídeo</button>
          <button type="button" class="btn btn-secondary btn-sm" id="studioVideoNextBtn">⏭</button>
        </div>
      </div>

      <div class="video-stage" id="studioVideoStage"></div>
      <div class="progress-track" style="margin-top:12px;">
        <div class="progress-fill" id="studioVideoProgress" style="width:0%"></div>
      </div>
    `;

    function drawScene() {
      const sc = state.videoScenes[state.videoIdx];
      const pct = Math.round(((state.videoIdx + 1) / state.videoScenes.length) * 100);
      $("studioVideoProgress").style.width = `${pct}%`;

      $("studioVideoStage").innerHTML = `
        <div class="video-scene-inner" style="--scene-color:${escapeHtml(sc.color)};">
          <div class="video-scene-badge">${escapeHtml(sc.kicker)} · ${state.videoIdx + 1}/${state.videoScenes.length}</div>
          <div class="video-scene-emoji">${sc.emoji}</div>
          <h2 class="video-scene-title">${escapeHtml(sc.headline)}</h2>
          <div class="video-scene-cards">
            ${sc.points.map((pt, i) => `<div class="video-point-pill" style="animation-delay:${i * 0.14}s">${escapeHtml(pt)}</div>`).join("")}
          </div>
          <div class="video-subtitle-bar">💬 ${escapeHtml(sc.narration)}</div>
        </div>
      `;
    }

    async function playScene(idx) {
      if (idx >= state.videoScenes.length) {
        stopVideoPlayback();
        state.videoIdx = 0;
        drawScene();
        ctx.toast("¡Resumen de vídeo completado!", "🎬");
        return;
      }
      stopVideoPlayback();
      const token = state.videoToken;
      state.videoIdx = idx;
      state.videoPlaying = true;
      drawScene();

      const btn = $("studioVideoPlayBtn");
      if (btn) btn.textContent = "⏳ Narrando...";

      const sc = state.videoScenes[idx];
      const synth = await AI.synthesizeSpeechAudio(sc.narration, { lang: "es-MX" });
      if (token !== state.videoToken) return;

      if (synth && synth.url) {
        if (!state.videoAudioEl) state.videoAudioEl = new Audio();
        state.videoAudioEl.src = synth.url;
        state.videoAudioEl.playbackRate = 1.05;
        state.videoAudioEl.onended = () => {
          if (token === state.videoToken && state.videoPlaying) playScene(idx + 1);
        };
        if (btn) btn.textContent = "⏸ Pausar vídeo";
        state.videoAudioEl.play().catch(() => {});
        return;
      }

      // Fallback auto-advance timer (or browser speechSynthesis on mobile/GitHub Pages)
      if ("speechSynthesis" in window && window.speechSynthesis.getVoices().length > 0) {
        const u = new SpeechSynthesisUtterance(sc.narration);
        u.lang = "es-ES";
        u.onend = () => { if (token === state.videoToken && state.videoPlaying) playScene(idx + 1); };
        if (btn) btn.textContent = "⏸ Pausar vídeo";
        setTimeout(() => { if (token === state.videoToken) window.speechSynthesis.speak(u); }, 60);
      } else {
        if (btn) btn.textContent = "⏸ Pausar vídeo";
        setTimeout(() => { if (token === state.videoToken && state.videoPlaying) playScene(idx + 1); }, 5500);
      }
    }

    $("studioVideoPlayBtn").addEventListener("click", () => {
      if (state.videoPlaying) stopVideoPlayback();
      else playScene(state.videoIdx);
    });
    $("studioVideoPrevBtn").addEventListener("click", () => {
      const next = Math.max(0, state.videoIdx - 1);
      if (state.videoPlaying) playScene(next);
      else { state.videoIdx = next; drawScene(); }
    });
    $("studioVideoNextBtn").addEventListener("click", () => {
      const next = Math.min(state.videoScenes.length - 1, state.videoIdx + 1);
      if (state.videoPlaying) playScene(next);
      else { state.videoIdx = next; drawScene(); }
    });

    drawScene();
  }

  // ========================================================================
  // FORMAT 3: MAPA MENTAL VISUAL INTERACTIVO (SVG + DETAIL INSPECTOR)
  // ========================================================================
  function renderMindMap(note, kb, host) {
    const branches = kb.sections.slice(0, 6).map((sec, idx) => {
      const secConcepts = kb.concepts.filter((c) => c.section === sec.title);
      const leaves = secConcepts.length
        ? secConcepts.slice(0, 3).map((c) => ({ label: c.term, detail: c.definition }))
        : sec.points.slice(0, 3).map((p, pIdx) => ({
            label: p.split(/[:.—-]/)[0].slice(0, 28) || `Idea ${pIdx + 1}`,
            detail: p,
          }));
      return {
        title: sec.title,
        color: BRANCH_COLORS[idx % BRANCH_COLORS.length],
        leaves,
      };
    });

    // Layout SVG cleanly (1000 x 560 radial-balanced mind map)
    const W = 1000;
    const H = 560;
    const cx = W / 2;
    const cy = H / 2;

    const leftBranches = branches.filter((_, i) => i % 2 === 0);
    const rightBranches = branches.filter((_, i) => i % 2 === 1);

    const svgNodes = [];
    const svgPaths = [];
    const detailMap = new Map();

    function layoutSide(list, dir) {
      const count = list.length;
      if (!count) return;
      const stepY = H / (count + 1);
      list.forEach((br, bIdx) => {
        const bx = cx + dir * 225;
        const by = stepY * (bIdx + 1);
        const midX = cx + dir * 115;

        svgPaths.push(`<path d="M ${cx} ${cy} C ${midX} ${cy}, ${midX} ${by}, ${bx} ${by}" stroke="${br.color}" stroke-width="3.5" fill="none" opacity="0.85" />`);

        const brId = `mm-b-${dir}-${bIdx}`;
        detailMap.set(brId, { title: br.title, detail: br.leaves.map((l) => `• ${l.label}: ${l.detail}`).join("\n") });
        const shortBr = br.title.length > 22 ? br.title.slice(0, 20) + "…" : br.title;
        svgNodes.push(`
          <g class="mm-node branch" data-mm-id="${brId}" transform="translate(${bx}, ${by})">
            <rect x="-86" y="-20" width="172" height="40" rx="20" fill="${br.color}" />
            <text text-anchor="middle" dy="5" fill="#fff" font-size="12.5" font-weight="700">${escapeHtml(shortBr)}</text>
          </g>
        `);

        const lCount = br.leaves.length;
        const spread = Math.min(46, Math.max(32, 110 / Math.max(1, lCount)));
        br.leaves.forEach((leaf, lIdx) => {
          const lx = bx + dir * 195;
          const ly = by + (lIdx - (lCount - 1) / 2) * spread;
          const lMidX = (bx + lx) / 2;
          svgPaths.push(`<path d="M ${bx + dir * 82} ${by} C ${lMidX} ${by}, ${lMidX} ${ly}, ${lx - dir * 70} ${ly}" stroke="${br.color}" stroke-width="2" fill="none" opacity="0.55" />`);

          const leafId = `mm-l-${dir}-${bIdx}-${lIdx}`;
          detailMap.set(leafId, { title: leaf.label, detail: leaf.detail, color: br.color });
          const shortLeaf = leaf.label.length > 20 ? leaf.label.slice(0, 18) + "…" : leaf.label;
          svgNodes.push(`
            <g class="mm-node leaf" data-mm-id="${leafId}" transform="translate(${lx}, ${ly})">
              <rect x="-74" y="-14" width="148" height="28" rx="14" fill="var(--surface)" stroke="${br.color}" stroke-width="2" />
              <text text-anchor="middle" dy="4" fill="var(--text)" font-size="11.5" font-weight="600">${escapeHtml(shortLeaf)}</text>
            </g>
          `);
        });
      });
    }

    layoutSide(leftBranches, -1);
    layoutSide(rightBranches, 1);

    const centerLabel = note.title.length > 24 ? note.title.slice(0, 22) + "…" : note.title;
    detailMap.set("mm-center", { title: note.title, detail: note.summary || kb.summary || "Tema central del mapa mental." });

    host.innerHTML = `
      <div class="studio-viewer-head">
        <div>
          <span class="q-type-badge" style="color:#8b5cf6;background:rgba(139,92,246,0.14);">🕸️ Mapa Mental Interactivo</span>
          <h3 style="margin:2px 0 0;">${escapeHtml(note.title)}</h3>
        </div>
        <div class="studio-viewer-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="downloadMindMapSvgBtn">⬇ Descargar SVG</button>
        </div>
      </div>
      <div class="mindmap-canvas-wrap">
        <svg id="mindmapSvg" viewBox="0 0 ${W} ${H}" class="mindmap-svg">
          ${svgPaths.join("\n")}
          ${svgNodes.join("\n")}
          <g class="mm-node center" data-mm-id="mm-center" transform="translate(${cx}, ${cy})">
            <rect x="-105" y="-28" width="210" height="56" rx="28" fill="url(#mmCenterGrad)" />
            <text text-anchor="middle" dy="5" fill="#fff" font-size="14" font-weight="800">${escapeHtml(centerLabel)}</text>
          </g>
          <defs>
            <linearGradient id="mmCenterGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#6c5ce7"/>
              <stop offset="100%" stop-color="#3b82f6"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div class="mindmap-inspector" id="mindmapInspector">
        <strong>💡 Haz clic en cualquier nodo del mapa</strong> para ver su explicación detallada aquí.
      </div>
    `;

    host.querySelectorAll(".mm-node").forEach((node) => {
      node.addEventListener("click", () => {
        const info = detailMap.get(node.dataset.mmId);
        if (!info) return;
        $("mindmapInspector").innerHTML = `
          <div style="font-weight:800; color:${escapeHtml(info.color || "var(--primary)")}; margin-bottom:4px;">📌 ${escapeHtml(info.title)}</div>
          <div style="white-space:pre-line; font-size:0.9rem;">${escapeHtml(info.detail)}</div>
        `;
      });
    });

    $("downloadMindMapSvgBtn").addEventListener("click", () => {
      const svgEl = $("mindmapSvg");
      const raw = new XMLSerializer().serializeToString(svgEl)
        .replace(/var\(--surface\)/g, "#ffffff")
        .replace(/var\(--text\)/g, "#14172a");
      const blob = new Blob([raw], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mapa-mental-${note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
      a.click();
      URL.revokeObjectURL(url);
      ctx.toast("Mapa mental descargado (.svg)", "🕸️");
    });
  }

  // ========================================================================
  // FORMAT 4: INFORMES DE ESTUDIO (GUÍA, EJECUTIVO, GLOSARIO, FAQ)
  // ========================================================================
  function buildReportMarkdown(note, kb, type) {
    if (type === "glossary") {
      const items = kb.concepts.length
        ? kb.concepts.map((c) => `- **${c.term}**: ${c.definition}`)
        : kb.facts.slice(0, 8).map((f, i) => `- **Concepto ${i + 1}**: ${f.text}`);
      return `## 📖 Glosario de Términos — ${note.title}\n\n${items.join("\n")}`;
    }
    if (type === "faq") {
      const faqs = kb.concepts.slice(0, 6).map((c) => `### ❓ ¿Qué es ${c.term} y por qué es relevante?\n${c.definition}`);
      return `## ❓ Preguntas Frecuentes (FAQ) — ${note.title}\n\n${faqs.join("\n\n") || kb.summary}`;
    }
    if (type === "executive") {
      return `## ⚡ Resumen Ejecutivo para Examen — ${note.title}\n\n> 💡 **Idea central:** ==${note.summary || kb.summary}==\n\n### Puntos de alta probabilidad en examen\n${kb.concepts
        .slice(0, 6)
        .map((c) => `- **${c.term}**: ==${c.definition}==`)
        .join("\n")}\n\n### Checklist de dominio\n${kb.sections.map((s) => `- [ ] Explicar con tus palabras: ${s.title}`).join("\n")}`;
    }
    // Full Study Guide
    return `## 📘 Guía de Estudio Completa — ${note.title}\n\n${note.summary ? `> ${note.summary}\n` : ""}\n${kb.sections
      .map((s) => `### ${s.title}\n${s.points.map((p) => `- ${p}`).join("\n")}`)
      .join("\n\n")}\n\n### 🎯 Autoevaluación rápida\n${kb.concepts
      .slice(0, 4)
      .map((c) => `- ¿Cómo definirías "${c.term}"? :: ${c.definition}`)
      .join("\n")}`;
  }

  function renderReport(note, kb, host) {
    let currentMd = buildReportMarkdown(note, kb, state.reportType);

    host.innerHTML = `
      <div class="studio-viewer-head">
        <div>
          <span class="q-type-badge" style="color:#ec4899;background:rgba(236,72,153,0.14);">📋 Informes de Estudio</span>
          <h3 style="margin:2px 0 0;">${escapeHtml(note.title)}</h3>
        </div>
        <div class="studio-viewer-actions">
          <select id="reportTypeSelect" class="select-sm">
            <option value="guide" ${state.reportType === "guide" ? "selected" : ""}>📘 Guía de estudio</option>
            <option value="executive" ${state.reportType === "executive" ? "selected" : ""}>⚡ Resumen ejecutivo</option>
            <option value="glossary" ${state.reportType === "glossary" ? "selected" : ""}>📖 Glosario completo</option>
            <option value="faq" ${state.reportType === "faq" ? "selected" : ""}>❓ Preguntas frecuentes</option>
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="saveReportAsNoteBtn">💾 Guardar como apunte</button>
        </div>
      </div>
      <div class="report-paper markdown-body" id="studioReportBody">${renderMarkdown(currentMd)}</div>
    `;

    $("reportTypeSelect").addEventListener("change", (e) => {
      state.reportType = e.target.value;
      currentMd = buildReportMarkdown(note, kb, state.reportType);
      $("studioReportBody").innerHTML = renderMarkdown(currentMd);
    });

    $("saveReportAsNoteBtn").addEventListener("click", () => {
      const labels = { guide: "Guía", executive: "Resumen Ejecutivo", glossary: "Glosario", faq: "FAQ" };
      ctx.saveTextAsNote({
        title: `${labels[state.reportType]}: ${note.title}`,
        subjectId: note.subjectId,
        content: currentMd,
      });
    });
  }

  // ========================================================================
  // FORMAT 5: INFOGRAFÍA VISUAL DE ESTUDIO
  // ========================================================================
  function renderInfographic(note, kb, host) {
    const subj = ctx.getSubject(note.subjectId);
    const keyBlocks = kb.concepts.length
      ? kb.concepts.slice(0, 6)
      : kb.facts.slice(0, 6).map((f, i) => ({ term: `Punto ${i + 1}`, definition: f.text }));

    host.innerHTML = `
      <div class="studio-viewer-head">
        <div>
          <span class="q-type-badge" style="color:#f59e0b;background:var(--warn-soft);">📊 Infografía Visual</span>
          <h3 style="margin:2px 0 0;">${escapeHtml(note.title)}</h3>
        </div>
        <div class="studio-viewer-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="printInfographicBtn">🖨️ Imprimir / Guardar PDF</button>
        </div>
      </div>

      <div class="infographic-poster" id="infographicPoster">
        <div class="info-hero" style="background: linear-gradient(135deg, ${escapeHtml(subj.color)} 0%, #5b4cff 100%);">
          <span class="info-subject-tag">${escapeHtml(subj.name)} · INFOGRAFÍA DE ESTUDIO</span>
          <h2>${escapeHtml(note.title)}</h2>
          <p>${escapeHtml(note.summary || kb.summary || "Mapa visual resumido con los pilares esenciales del tema.")}</p>
          <div class="info-kpis">
            <div><strong>${kb.sections.length}</strong><span>Bloques</span></div>
            <div><strong>${kb.concepts.length}</strong><span>Conceptos</span></div>
            <div><strong>${kb.facts.length}</strong><span>Datos clave</span></div>
          </div>
        </div>

        <div class="info-blocks-grid">
          ${keyBlocks
            .map(
              (c, i) => `
              <div class="info-card" style="--info-accent:${BRANCH_COLORS[i % BRANCH_COLORS.length]};">
                <div class="info-num">0${i + 1}</div>
                <h4>${escapeHtml(c.term)}</h4>
                <p>${escapeHtml(c.definition)}</p>
              </div>
            `
            )
            .join("")}
        </div>

        <div class="info-cheat-footer">
          <strong>🏆 Clave de oro para tu examen:</strong>
          <span>Domina la relación entre ${keyBlocks.slice(0, 3).map((b) => `"${escapeHtml(b.term)}"`).join(", ")} y podrás responder la mayoría de preguntas sobre ${escapeHtml(note.title)}.</span>
        </div>
      </div>
    `;

    $("printInfographicBtn").addEventListener("click", () => window.print());
  }

  function init(appContext) {
    ctx = appContext;
    $("studioNoteSelect")?.addEventListener("change", (e) => {
      state.noteId = e.target.value;
      if (state.activeFormat) openStudioFormat(state.activeFormat);
    });
    document.querySelectorAll(".studio-format-btn").forEach((btn) => {
      btn.addEventListener("click", () => openStudioFormat(btn.dataset.studioFormat));
    });
  }

  global.KnowStudioFormats = {
    init,
    renderStudioHub,
    openStudioFormat,
    stopVideoPlayback,
  };
})(window);

/* ==========================================================================
   KnowSpace — Study Extras Controller
   1. Shared 6-Type Interactive Question Engine (with SVG line matching!)
   2. Duolingo-Style Learning Path (Camino por pasos)
   3. Study Arcade Games (Parejas, Contrarreloj, Descifra el Concepto)
   4. Audio-Chisme / Historia Studio (Web Speech API Podcast Player)
   ========================================================================== */

(function (global) {
  "use strict";

  const { escapeHtml } = window.KnowMarkdown;
  const AI = window.KnowAI;

  let ctx = null; // injected from app.js: { getData, persist, toast, getSubject, navigate }
  const $ = (id) => document.getElementById(id);

  // ========================================================================
  // 1. SHARED 6-TYPE INTERACTIVE QUESTION RENDERER
  //    Supports: single, multi, tf, match (with SVG lines!), fill, open
  // ========================================================================
  const TYPE_LABELS = {
    single: "Selección única",
    multi: "Selección múltiple",
    tf: "Verdadero / Falso",
    match: "Unir con líneas",
    fill: "Completar",
    open: "Argumentar",
  };

  function renderInteractiveQuestion(container, question, onEvaluated) {
    const qType = question.type || "single";
    container.innerHTML = "";

    const badge = document.createElement("div");
    badge.className = "q-type-badge";
    badge.textContent = TYPE_LABELS[qType] || "Pregunta";
    container.appendChild(badge);

    const title = document.createElement("h3");
    title.className = "quiz-q-text";
    title.innerHTML = escapeHtml(question.question).replace(/\n/g, "<br>");
    container.appendChild(title);

    const body = document.createElement("div");
    body.className = "q-interactive-body";
    container.appendChild(body);

    const fb = document.createElement("div");
    fb.className = "quiz-feedback hidden";
    container.appendChild(fb);

    let locked = false;

    function finish(isCorrect, detailHtml, userSummary, correctSummary) {
      if (locked) return;
      locked = true;
      fb.classList.remove("hidden", "correct", "wrong");
      fb.classList.add(isCorrect ? "correct" : "wrong");
      fb.innerHTML = `<strong>${isCorrect ? "✅ ¡Correcto!" : "❌ Necesita repaso"}</strong>${
        detailHtml ? `<div style="margin-top:5px;">${detailHtml}</div>` : ""
      }${question.explanation ? `<div class="muted-sm" style="margin-top:5px;">💡 ${escapeHtml(question.explanation)}</div>` : ""}`;

      onEvaluated({
        isCorrect,
        question: question.question,
        chosenText: userSummary,
        correctText: correctSummary,
        explanation: question.explanation || "",
      });
    }

    // --- TYPE 1: SINGLE CHOICE ---
    if (qType === "single") {
      const optsWrap = document.createElement("div");
      optsWrap.className = "quiz-options";
      const letters = ["A", "B", "C", "D", "E"];
      (question.options || []).forEach((opt, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option-btn";
        btn.innerHTML = `<span class="quiz-option-letter">${letters[idx] || idx + 1}</span><span>${escapeHtml(opt)}</span>`;
        btn.addEventListener("click", () => {
          if (locked) return;
          const ok = idx === question.correctIndex;
          optsWrap.querySelectorAll(".quiz-option-btn").forEach((b, bIdx) => {
            b.disabled = true;
            if (bIdx === question.correctIndex) b.classList.add("correct");
            else if (bIdx === idx && !ok) b.classList.add("wrong");
          });
          finish(ok, "", opt, question.options[question.correctIndex]);
        });
        optsWrap.appendChild(btn);
      });
      body.appendChild(optsWrap);
      return;
    }

    // --- TYPE 2: MULTIPLE SELECTION ---
    if (qType === "multi") {
      const hint = document.createElement("p");
      hint.className = "muted-xs";
      hint.textContent = "Marca todas las opciones que sean correctas y luego pulsa Comprobar:";
      hint.style.marginBottom = "10px";
      body.appendChild(hint);

      const selected = new Set();
      const optsWrap = document.createElement("div");
      optsWrap.className = "quiz-options";
      const correctSet = new Set(question.correctIndices || []);

      (question.options || []).forEach((opt, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option-btn multi-opt";
        btn.innerHTML = `<span class="quiz-check-box"></span><span>${escapeHtml(opt)}</span>`;
        btn.addEventListener("click", () => {
          if (locked) return;
          if (selected.has(idx)) {
            selected.delete(idx);
            btn.classList.remove("selected");
          } else {
            selected.add(idx);
            btn.classList.add("selected");
          }
        });
        optsWrap.appendChild(btn);
      });
      body.appendChild(optsWrap);

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-primary";
      checkBtn.style.marginTop = "14px";
      checkBtn.textContent = "Comprobar selección";
      checkBtn.addEventListener("click", () => {
        if (locked) return;
        if (!selected.size) {
          ctx.toast("Selecciona al menos una opción.", "⚠️");
          return;
        }
        const ok = selected.size === correctSet.size && [...selected].every((i) => correctSet.has(i));
        optsWrap.querySelectorAll(".quiz-option-btn").forEach((b, bIdx) => {
          b.disabled = true;
          if (correctSet.has(bIdx)) b.classList.add("correct");
          else if (selected.has(bIdx)) b.classList.add("wrong");
        });
        checkBtn.disabled = true;
        const chosenStr = [...selected].map((i) => question.options[i]).join(" · ");
        const corrStr = [...correctSet].map((i) => question.options[i]).join(" · ");
        finish(ok, "", chosenStr, corrStr);
      });
      body.appendChild(checkBtn);
      return;
    }

    // --- TYPE 3: TRUE / FALSE ---
    if (qType === "tf") {
      const wrap = document.createElement("div");
      wrap.className = "tf-grid";
      [
        { val: true, label: "✅ Verdadero" },
        { val: false, label: "❌ Falso" },
      ].forEach((item) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option-btn tf-btn";
        btn.textContent = item.label;
        btn.addEventListener("click", () => {
          if (locked) return;
          const ok = item.val === Boolean(question.correctBool);
          wrap.querySelectorAll(".tf-btn").forEach((b, i) => {
            const bVal = i === 0;
            b.disabled = true;
            if (bVal === Boolean(question.correctBool)) b.classList.add("correct");
            else if (bVal === item.val && !ok) b.classList.add("wrong");
          });
          finish(ok, "", item.val ? "Verdadero" : "Falso", question.correctBool ? "Verdadero" : "Falso");
        });
        wrap.appendChild(btn);
      });
      body.appendChild(wrap);
      return;
    }

    // --- TYPE 4: MATCHING / UNIR CON LÍNEAS (Interactive SVG lines!) ---
    if (qType === "match") {
      const pairs = question.pairs || [];
      const rightShuffled = AI.shuffleArray(pairs.map((p, idx) => ({ origIdx: idx, text: p.right })));
      const lineColors = ["#5b4cff", "#10b981", "#f59e0b", "#ec4899", "#06b6d4"];
      const connections = new Map(); // leftIdx -> rightDomIdx
      let activeLeft = null;

      const hint = document.createElement("p");
      hint.className = "muted-xs";
      hint.textContent = "Haz clic en un término de la izquierda y luego en su pareja de la derecha para unirlos con una línea:";
      hint.style.marginBottom = "10px";
      body.appendChild(hint);

      const board = document.createElement("div");
      board.className = "match-board";
      board.innerHTML = `
        <svg class="match-svg-layer"></svg>
        <div class="match-col match-left"></div>
        <div class="match-col match-right"></div>
      `;
      body.appendChild(board);

      const svg = board.querySelector(".match-svg-layer");
      const leftCol = board.querySelector(".match-left");
      const rightCol = board.querySelector(".match-right");

      pairs.forEach((p, lIdx) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "match-node left";
        el.dataset.lIdx = String(lIdx);
        el.innerHTML = `<span class="match-text">${escapeHtml(p.left)}</span><span class="match-dot"></span>`;
        el.addEventListener("click", () => {
          if (locked) return;
          activeLeft = activeLeft === lIdx ? null : lIdx;
          refreshMatchBoard();
        });
        leftCol.appendChild(el);
      });

      rightShuffled.forEach((rItem, rDomIdx) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "match-node right";
        el.dataset.rDomIdx = String(rDomIdx);
        el.innerHTML = `<span class="match-dot"></span><span class="match-text">${escapeHtml(rItem.text)}</span>`;
        el.addEventListener("click", () => {
          if (locked || activeLeft === null) return;
          // Disconnect any previous left node pointing to this right node
          for (const [k, v] of connections.entries()) {
            if (v === rDomIdx) connections.delete(k);
          }
          connections.set(activeLeft, rDomIdx);
          activeLeft = null;
          refreshMatchBoard();
        });
        rightCol.appendChild(el);
      });

      function drawLines(graded = false) {
        const boardRect = board.getBoundingClientRect();
        svg.setAttribute("viewBox", `0 0 ${Math.max(1, boardRect.width)} ${Math.max(1, boardRect.height)}`);
        svg.innerHTML = "";
        for (const [lIdx, rDomIdx] of connections.entries()) {
          const lEl = leftCol.querySelector(`[data-l-idx="${lIdx}"] .match-dot`);
          const rEl = rightCol.querySelector(`[data-r-dom-idx="${rDomIdx}"] .match-dot`);
          if (!lEl || !rEl) continue;
          const lr = lEl.getBoundingClientRect();
          const rr = rEl.getBoundingClientRect();
          const x1 = lr.left + lr.width / 2 - boardRect.left;
          const y1 = lr.top + lr.height / 2 - boardRect.top;
          const x2 = rr.left + rr.width / 2 - boardRect.left;
          const y2 = rr.top + rr.height / 2 - boardRect.top;
          const midX = (x1 + x2) / 2;
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`);
          let stroke = lineColors[lIdx % lineColors.length];
          if (graded) {
            stroke = rightShuffled[rDomIdx].origIdx === lIdx ? "#10b981" : "#ef4444";
          }
          path.setAttribute("stroke", stroke);
          path.setAttribute("stroke-width", "3");
          path.setAttribute("fill", "none");
          path.setAttribute("stroke-linecap", "round");
          svg.appendChild(path);
        }
      }

      function refreshMatchBoard() {
        leftCol.querySelectorAll(".match-node").forEach((n) => {
          const idx = Number(n.dataset.lIdx);
          n.classList.toggle("active", activeLeft === idx);
          n.classList.toggle("paired", connections.has(idx));
          const dot = n.querySelector(".match-dot");
          dot.style.background = connections.has(idx) ? lineColors[idx % lineColors.length] : "";
        });
        rightCol.querySelectorAll(".match-node").forEach((n) => {
          const rIdx = Number(n.dataset.rDomIdx);
          let pairedLeft = null;
          for (const [k, v] of connections.entries()) {
            if (v === rIdx) pairedLeft = k;
          }
          n.classList.toggle("paired", pairedLeft !== null);
          const dot = n.querySelector(".match-dot");
          dot.style.background = pairedLeft !== null ? lineColors[pairedLeft % lineColors.length] : "";
        });
        requestAnimationFrame(() => drawLines(false));
      }

      const actionsRow = document.createElement("div");
      actionsRow.style.cssText = "display:flex; gap:10px; margin-top:14px; flex-wrap:wrap;";
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "btn btn-ghost btn-sm";
      clearBtn.textContent = "↺ Limpiar líneas";
      clearBtn.addEventListener("click", () => {
        if (locked) return;
        connections.clear();
        activeLeft = null;
        refreshMatchBoard();
      });

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-primary";
      checkBtn.textContent = "Comprobar uniones";
      checkBtn.addEventListener("click", () => {
        if (locked) return;
        if (connections.size < pairs.length) {
          ctx.toast(`Une todos los pares (${connections.size}/${pairs.length}) antes de comprobar.`, "⚠️");
          return;
        }
        let correctCount = 0;
        for (const [lIdx, rDomIdx] of connections.entries()) {
          const isPairOk = rightShuffled[rDomIdx].origIdx === lIdx;
          if (isPairOk) correctCount++;
          leftCol.querySelector(`[data-l-idx="${lIdx}"]`).classList.add(isPairOk ? "correct" : "wrong");
          rightCol.querySelector(`[data-r-dom-idx="${rDomIdx}"]`).classList.add(isPairOk ? "correct" : "wrong");
        }
        drawLines(true);
        checkBtn.disabled = true;
        clearBtn.disabled = true;
        const allOk = correctCount === pairs.length;
        const corrHtml = pairs.map((p) => `• <strong>${escapeHtml(p.left)}</strong> → ${escapeHtml(p.right)}`).join("<br>");
        finish(
          allOk,
          `Acertaste <strong>${correctCount} de ${pairs.length}</strong> pares.<div style="margin-top:6px; font-size:0.84rem;">${corrHtml}</div>`,
          `${correctCount}/${pairs.length} pares correctos`,
          `${pairs.length}/${pairs.length} pares`
        );
      });

      actionsRow.appendChild(checkBtn);
      actionsRow.appendChild(clearBtn);
      body.appendChild(actionsRow);
      return;
    }

    // --- TYPE 5: FILL IN THE BLANK / COMPLETAR ---
    if (qType === "fill") {
      const input = document.createElement("input");
      input.type = "text";
      input.className = "fill-blank-input";
      input.placeholder = "Escribe aquí la respuesta faltante...";
      input.autocomplete = "off";
      body.appendChild(input);

      if (Array.isArray(question.wordBank) && question.wordBank.length) {
        const bankLabel = document.createElement("div");
        bankLabel.className = "muted-xs";
        bankLabel.style.margin = "10px 0 6px";
        bankLabel.textContent = "Banco de palabras (opcional, haz clic para rellenar):";
        body.appendChild(bankLabel);

        const bankWrap = document.createElement("div");
        bankWrap.className = "word-bank-row";
        question.wordBank.forEach((word) => {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "chip";
          chip.textContent = word;
          chip.addEventListener("click", () => {
            if (locked) return;
            input.value = word;
            input.focus();
          });
          bankWrap.appendChild(chip);
        });
        body.appendChild(bankWrap);
      }

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-primary";
      checkBtn.style.marginTop = "14px";
      checkBtn.textContent = "Comprobar respuesta";

      function evaluateFill() {
        if (locked) return;
        const val = input.value.trim();
        if (!val) {
          ctx.toast("Escribe una palabra para completar el espacio.", "⚠️");
          return;
        }
        const normUser = AI.normalizeText(val);
        const normAns = AI.normalizeText(question.answer || "");
        const ok =
          normUser === normAns ||
          (normAns.length >= 5 && (normUser.includes(normAns) || normAns.includes(normUser)));
        input.disabled = true;
        input.classList.add(ok ? "correct" : "wrong");
        checkBtn.disabled = true;
        finish(
          ok,
          ok ? `¡Exacto! "${escapeHtml(question.answer)}"` : `Respuesta correcta: <strong>${escapeHtml(question.answer)}</strong>`,
          val,
          question.answer
        );
      }

      checkBtn.addEventListener("click", evaluateFill);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          evaluateFill();
        }
      });
      body.appendChild(checkBtn);
      return;
    }

    // --- TYPE 6: OPEN ARGUMENT / ARGUMENTAR ---
    if (qType === "open") {
      const ta = document.createElement("textarea");
      ta.rows = 4;
      ta.className = "open-answer-textarea";
      ta.placeholder = "Escribe tu explicación o argumento con tus propias palabras...";
      body.appendChild(ta);

      const checkBtn = document.createElement("button");
      checkBtn.type = "button";
      checkBtn.className = "btn btn-primary";
      checkBtn.style.marginTop = "12px";
      checkBtn.textContent = "✨ Evaluar mi argumento";
      checkBtn.addEventListener("click", async () => {
        if (locked) return;
        const ans = ta.value.trim();
        if (ans.length < 5) {
          ctx.toast("Desarrolla un poco más tu argumento antes de evaluar.", "⚠️");
          return;
        }
        checkBtn.disabled = true;
        checkBtn.textContent = "Evaluando...";
        ta.disabled = true;

        const grade = await AI.gradeOpenAnswer(ans, question);
        checkBtn.textContent = "✓ Evaluado";
        const kwHtml = grade.matchedKeywords?.length
          ? `<div style="margin-top:6px; font-size:0.82rem;">Conceptos cubiertos: ${grade.matchedKeywords
              .map((k) => `<span class="tag-chip">${escapeHtml(k)}</span>`)
              .join(" ")}</div>`
          : "";
        const refHtml = question.modelAnswer
          ? `<div class="model-answer-box"><strong>📖 Respuesta de referencia:</strong> ${escapeHtml(question.modelAnswer)}</div>`
          : "";

        finish(
          grade.passed,
          `<strong>Puntuación estimada: ${grade.score}%</strong> — ${escapeHtml(grade.feedback)}${kwHtml}${refHtml}`,
          `${ans.slice(0, 90)}${ans.length > 90 ? "..." : ""} (${grade.score}%)`,
          question.modelAnswer || "Argumentación clave"
        );
      });
      body.appendChild(checkBtn);
    }
  }

  // ========================================================================
  // 2. DUOLINGO-STYLE LEARNING PATH (CAMINO DE APRENDIZAJE)
  // ========================================================================
  const pathState = {
    activePathId: null,
    activeStepIdx: null,
    hearts: 3,
    phase: "explain", // 'explain' | 'questions'
    slideIdx: 0,
    qIdx: 0,
    correctCount: 0,
    totalCount: 0,
  };

  function ensurePathsArray() {
    const data = ctx.getData();
    if (!Array.isArray(data.paths)) data.paths = [];
    if (!data.stats) data.stats = {};
    if (typeof data.stats.totalXp !== "number") data.stats.totalXp = 0;
    if (typeof data.stats.streak !== "number") data.stats.streak = 1;
    return data.paths;
  }

  function renderPathView(preselectNoteId = null) {
    const data = ctx.getData();
    ensurePathsArray();
    $("pathLessonRunner").classList.add("hidden");
    $("pathMainView").classList.remove("hidden");

    // Populate note selector
    const sel = $("pathNoteSelect");
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(ctx.getSubject(n.subjectId).name)})</option>`)
      .join("");

    if (preselectNoteId && data.notes.some((n) => n.id === preselectNoteId)) {
      sel.value = preselectNoteId;
      // Auto-create or load path for this note
      let existing = data.paths.find((p) => p.noteId === preselectNoteId);
      if (!existing) {
        const note = data.notes.find((n) => n.id === preselectNoteId);
        existing = AI.generateLearningPath(note, 5);
        data.paths.unshift(existing);
        ctx.persist();
      }
      pathState.activePathId = existing.id;
    } else if (!pathState.activePathId && data.paths.length) {
      pathState.activePathId = data.paths[0].id;
    } else if (!pathState.activePathId && data.notes.length) {
      const firstPath = AI.generateLearningPath(data.notes[0], 5);
      data.paths.unshift(firstPath);
      ctx.persist();
      pathState.activePathId = firstPath.id;
    }

    // Top stats strip
    $("pathXpVal").textContent = data.stats.totalXp || 0;
    $("pathStreakVal").textContent = data.stats.streak || 1;

    // Saved paths selector pills
    const pillsWrap = $("savedPathsPills");
    pillsWrap.innerHTML = data.paths
      .map((p) => {
        const done = p.steps.filter((s) => s.completed).length;
        const pct = Math.round((done / p.steps.length) * 100);
        return `
          <button class="chip ${p.id === pathState.activePathId ? "active" : ""}" data-select-path="${escapeHtml(p.id)}">
            <span>${pct === 100 ? "🏆" : "🗺️"} ${escapeHtml(p.title)}</span>
            <span class="chip-count">${pct}%</span>
          </button>
        `;
      })
      .join("");

    pillsWrap.querySelectorAll("[data-select-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pathState.activePathId = btn.dataset.selectPath;
        renderPathView();
      });
    });

    const activePath = data.paths.find((p) => p.id === pathState.activePathId);
    const canvas = $("duoPathCanvas");
    if (!activePath) {
      canvas.innerHTML = `<div class="empty-state"><div class="empty-icon">🗺️</div><h3>Elige un apunte para crear tu camino</h3><p>Dividiremos tu apunte en pasos guiados con explicaciones, práctica y prueba final.</p></div>`;
      return;
    }

    const completedCount = activePath.steps.filter((s) => s.completed).length;
    const masteryPct = Math.round((completedCount / activePath.steps.length) * 100);
    const subj = ctx.getSubject(activePath.subjectId);

    $("activePathTitle").textContent = activePath.title;
    $("activePathMeta").textContent = `${subj.name} · ${completedCount} de ${activePath.steps.length} pasos completados (${masteryPct}%)`;
    $("activePathProgressBar").style.width = `${masteryPct}%`;

    // Render Duolingo-style winding stepping-stone trail!
    const offsets = [0, 72, 18, -72, 0];
    canvas.innerHTML = `
      <div class="duo-trail">
        ${activePath.steps
          .map((step, idx) => {
            const prevCompleted = idx === 0 || activePath.steps[idx - 1].completed;
            const status = step.completed ? "completed" : prevCompleted ? "current" : "locked";
            const shift = offsets[idx % offsets.length];
            const stars = step.completed ? "⭐".repeat(step.stars || 3) : "";

            return `
              <div class="duo-node-row" style="--shift: ${shift}px;">
                ${idx > 0 ? `<div class="duo-connector ${prevCompleted ? "unlocked" : ""}"></div>` : ""}
                <button
                  type="button"
                  class="duo-node ${status} ${step.kind === "boss" ? "boss" : ""}"
                  data-step-idx="${idx}"
                  ${status === "locked" ? "disabled" : ""}
                >
                  ${status === "current" ? `<span class="duo-float-cta">EMPEZAR</span>` : ""}
                  <span class="duo-node-icon">${status === "locked" ? "🔒" : step.icon}</span>
                </button>
                <div class="duo-node-caption">
                  <div class="duo-step-tag">Paso ${idx + 1} · +${step.xpReward} XP ${stars}</div>
                  <strong>${escapeHtml(step.title)}</strong>
                  <span>${escapeHtml(step.subtitle)}</span>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;

    canvas.querySelectorAll(".duo-node:not(:disabled)").forEach((btn) => {
      btn.addEventListener("click", () => startPathStep(activePath, Number(btn.dataset.stepIdx)));
    });
  }

  function startPathStep(path, stepIdx) {
    const step = path.steps[stepIdx];
    if (!step) return;
    pathState.activeStepIdx = stepIdx;
    pathState.hearts = 3;
    pathState.slideIdx = 0;
    pathState.qIdx = 0;
    pathState.correctCount = 0;

    const questions = step.kind === "explain" ? step.checkQuestions || [] : step.questions || [];
    pathState.totalCount = questions.length;
    pathState.phase = step.kind === "explain" && step.cards?.length ? "explain" : "questions";

    $("pathMainView").classList.add("hidden");
    $("pathLessonRunner").classList.remove("hidden");
    $("pathLessonDoneCard").classList.add("hidden");
    $("pathLessonStage").classList.remove("hidden");
    $("pathLessonTitle").textContent = `Paso ${stepIdx + 1}: ${step.title}`;

    renderPathStepStage();
  }

  function renderPathStepStage() {
    const data = ctx.getData();
    const path = data.paths.find((p) => p.id === pathState.activePathId);
    const step = path?.steps[pathState.activeStepIdx];
    if (!step) return;

    $("pathHeartsDisplay").textContent = "❤️".repeat(Math.max(0, pathState.hearts)) + "🤍".repeat(Math.max(0, 3 - pathState.hearts));

    const stage = $("pathLessonStage");
    const nextBtn = $("pathLessonNextBtn");
    nextBtn.classList.add("hidden");

    // PHASE A: Concept Explanation Slides
    if (pathState.phase === "explain") {
      const cards = step.cards || [];
      const totalItems = cards.length + (step.checkQuestions?.length || 0);
      $("pathLessonProgressBar").style.width = `${Math.round((pathState.slideIdx / Math.max(1, totalItems)) * 100)}%`;

      const slide = cards[pathState.slideIdx];
      stage.innerHTML = `
        <div class="explain-slide">
          <span class="q-type-badge">📖 Concepto ${pathState.slideIdx + 1} de ${cards.length}</span>
          <h2 class="explain-heading">${escapeHtml(slide.heading)}</h2>
          <ul class="explain-points-list">
            ${slide.body.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}
          </ul>
          <div class="explain-tip">💡 Tómate unos segundos para entender este bloque antes de avanzar al reto.</div>
        </div>
      `;
      nextBtn.textContent =
        pathState.slideIdx + 1 < cards.length ? "Entendido, siguiente concepto →" : "¡Listo! Pasar a las preguntas →";
      nextBtn.classList.remove("hidden");
      nextBtn.onclick = () => {
        if (pathState.slideIdx + 1 < cards.length) {
          pathState.slideIdx++;
          renderPathStepStage();
        } else {
          pathState.phase = "questions";
          pathState.qIdx = 0;
          renderPathStepStage();
        }
      };
      return;
    }

    // PHASE B: Interactive Questions
    const questions = step.kind === "explain" ? step.checkQuestions || [] : step.questions || [];
    if (pathState.qIdx >= questions.length || pathState.hearts <= 0) {
      finishPathStep(path, step);
      return;
    }

    const totalItems = (step.cards?.length || 0) + questions.length;
    const currentOverall = (step.cards?.length || 0) + pathState.qIdx;
    $("pathLessonProgressBar").style.width = `${Math.round((currentOverall / Math.max(1, totalItems)) * 100)}%`;

    const q = questions[pathState.qIdx];
    renderInteractiveQuestion(stage, q, (result) => {
      if (result.isCorrect) {
        pathState.correctCount++;
      } else {
        pathState.hearts = Math.max(0, pathState.hearts - 1);
        $("pathHeartsDisplay").textContent =
          "❤️".repeat(Math.max(0, pathState.hearts)) + "🤍".repeat(Math.max(0, 3 - pathState.hearts));
      }

      nextBtn.textContent =
        pathState.hearts <= 0
          ? "Ver resultado"
          : pathState.qIdx + 1 >= questions.length
          ? "Completar paso →"
          : "Siguiente reto →";
      nextBtn.classList.remove("hidden");
      nextBtn.onclick = () => {
        pathState.qIdx++;
        renderPathStepStage();
      };
    });
  }

  function finishPathStep(path, step) {
    const data = ctx.getData();
    const total = Math.max(1, pathState.totalCount);
    const pct = Math.round((pathState.correctCount / total) * 100);
    const passed = pathState.hearts > 0 && (step.kind === "boss" ? pct >= 65 : pct >= 50);

    $("pathLessonStage").classList.add("hidden");
    $("pathLessonNextBtn").classList.add("hidden");
    $("pathLessonDoneCard").classList.remove("hidden");
    $("pathLessonProgressBar").style.width = "100%";

    if (passed) {
      const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : 1;
      const firstTime = !step.completed;
      step.completed = true;
      step.stars = Math.max(step.stars || 0, stars);
      const earned = firstTime ? step.xpReward : Math.round(step.xpReward * 0.4);
      path.xpEarned = (path.xpEarned || 0) + earned;
      data.stats.totalXp = (data.stats.totalXp || 0) + earned;
      ctx.persist();

      const allDone = path.steps.every((s) => s.completed);
      $("pathDoneEmoji").textContent = allDone ? "🏆" : "🎉";
      $("pathDoneHeadline").textContent = allDone ? "¡Dominaste el camino completo!" : "¡Paso superado!";
      $("pathDoneSummary").textContent = `Acertaste ${pathState.correctCount}/${total} (${pct}%) · Ganaste +${earned} XP · ${"⭐".repeat(stars)}`;
    } else {
      $("pathDoneEmoji").textContent = "💪";
      $("pathDoneHeadline").textContent = pathState.hearts <= 0 ? "Te quedaste sin vidas" : "¡Casi lo logras!";
      $("pathDoneSummary").textContent = `Obtuviste ${pct}%. Repasa un momento tus apuntes y vuelve a intentarlo para desbloquear el siguiente paso.`;
    }
  }

  // ========================================================================
  // 3. STUDY ARCADE GAMES (PAREJAS, CONTRARRELOJ, DESCIFRA EL CONCEPTO)
  // ========================================================================
  const gameState = {
    timerId: null,
    activeGame: null,
  };

  function stopActiveGameTimers() {
    if (gameState.timerId) {
      clearInterval(gameState.timerId);
      gameState.timerId = null;
    }
  }

  function renderGamesView(preselectNoteId = null) {
    stopActiveGameTimers();
    const data = ctx.getData();
    if (!data.stats.gameScores) data.stats.gameScores = {};

    $("gamesLobby").classList.remove("hidden");
    $("gameArena").classList.add("hidden");

    const sel = $("gameNoteSelect");
    const prev = sel.value;
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(ctx.getSubject(n.subjectId).name)})</option>`)
      .join("");
    if (preselectNoteId && data.notes.some((n) => n.id === preselectNoteId)) sel.value = preselectNoteId;
    else if (prev && data.notes.some((n) => n.id === prev)) sel.value = prev;

    const scores = data.stats.gameScores;
    $("bestScoreMemory").textContent = scores.memory ? `Récord: ${scores.memory} pts` : "Sin récord aún";
    $("bestScoreRush").textContent = scores.rush ? `Récord: ${scores.rush} pts` : "Sin récord aún";
    $("bestScoreScramble").textContent = scores.scramble ? `Récord: ${scores.scramble} pts` : "Sin récord aún";
  }

  function launchGame(gameType) {
    stopActiveGameTimers();
    const data = ctx.getData();
    const note = data.notes.find((n) => n.id === $("gameNoteSelect").value);
    if (!note) {
      ctx.toast("Crea al menos un apunte para jugar.", "⚠️");
      return;
    }
    const kb = AI.extractKnowledge(note);
    if (!kb.concepts.length) {
      ctx.toast("Este apunte necesita más contenido o conceptos para generar el juego.", "⚠️");
      return;
    }

    $("gamesLobby").classList.add("hidden");
    $("gameArena").classList.remove("hidden");
    $("gameArenaNoteName").textContent = note.title;

    if (gameType === "memory") startMemoryBlitz(kb);
    else if (gameType === "rush") startTriviaRush(kb);
    else if (gameType === "scramble") startConceptScramble(kb);
  }

  function saveGameHighScore(key, score) {
    const data = ctx.getData();
    if (!data.stats.gameScores) data.stats.gameScores = {};
    const prev = data.stats.gameScores[key] || 0;
    if (score > prev) data.stats.gameScores[key] = score;
    data.stats.totalXp = (data.stats.totalXp || 0) + Math.max(10, Math.round(score / 10));
    ctx.persist();
  }

  // --- GAME 1: RELÁMPAGO PAREJAS (Memory Match Blitz) ---
  function startMemoryBlitz(kb) {
    $("gameArenaTitle").textContent = "⚡ Relámpago de Parejas";
    const pairs = AI.shuffleArray(kb.concepts).slice(0, Math.min(6, kb.concepts.length));
    const cards = AI.shuffleArray([
      ...pairs.map((p, i) => ({ pairId: i, kind: "term", text: p.term })),
      ...pairs.map((p, i) => ({
        pairId: i,
        kind: "def",
        text: p.definition.length > 78 ? p.definition.slice(0, 75) + "..." : p.definition,
      })),
    ]);

    let seconds = 0;
    let score = 0;
    let combo = 0;
    let matchedPairs = 0;
    let firstPick = null;
    let busy = false;

    const stage = $("gameArenaStage");
    stage.innerHTML = `
      <div class="arcade-hud">
        <div class="hud-pill">⏱️ <span id="memTimer">00:00</span></div>
        <div class="hud-pill">🔥 Combo x<span id="memCombo">1</span></div>
        <div class="hud-pill highlight">🏆 <span id="memScore">0</span> pts</div>
      </div>
      <p class="muted-sm" style="margin-bottom:14px;">Empareja cada <strong>Concepto</strong> con su <strong>Definición</strong> lo más rápido posible.</p>
      <div class="memory-grid" id="memoryGrid"></div>
    `;

    gameState.timerId = setInterval(() => {
      seconds++;
      const m = String(Math.floor(seconds / 60)).padStart(2, "0");
      const s = String(seconds % 60).padStart(2, "0");
      const el = $("memTimer");
      if (el) el.textContent = `${m}:${s}`;
    }, 1000);

    const grid = $("memoryGrid");
    cards.forEach((c, idx) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = `memory-tile ${c.kind}`;
      tile.dataset.idx = String(idx);
      tile.innerHTML = `<span class="mem-kind-tag">${c.kind === "term" ? "Concepto" : "Definición"}</span><span>${escapeHtml(c.text)}</span>`;
      tile.addEventListener("click", () => {
        if (busy || tile.classList.contains("matched") || tile === firstPick?.el) return;
        tile.classList.add("selected");
        if (!firstPick) {
          firstPick = { card: c, el: tile };
          return;
        }
        busy = true;
        if (firstPick.card.pairId === c.pairId && firstPick.card.kind !== c.kind) {
          combo++;
          score += 100 * combo;
          matchedPairs++;
          firstPick.el.classList.remove("selected");
          tile.classList.remove("selected");
          firstPick.el.classList.add("matched");
          tile.classList.add("matched");
          $("memScore").textContent = String(score);
          $("memCombo").textContent = String(combo);
          firstPick = null;
          busy = false;

          if (matchedPairs === pairs.length) {
            stopActiveGameTimers();
            const timeBonus = Math.max(0, 300 - seconds * 5);
            const finalScore = score + timeBonus;
            saveGameHighScore("memory", finalScore);
            stage.innerHTML = `
              <div class="completion-card">
                <div class="completion-emoji">⚡</div>
                <h2>¡Tablero completado!</h2>
                <p class="quiz-final-score">${finalScore} puntos (incluye +${timeBonus} bono velocidad)</p>
                <p class="muted-sm">Tiempo total: ${seconds} segundos</p>
                <div class="empty-actions" style="margin-top:18px;">
                  <button class="btn btn-primary" id="replayMemBtn">🔄 Jugar otra vez</button>
                  <button class="btn btn-secondary" id="backLobbyMemBtn">Volver a juegos</button>
                </div>
              </div>
            `;
            $("replayMemBtn").addEventListener("click", () => startMemoryBlitz(kb));
            $("backLobbyMemBtn").addEventListener("click", () => renderGamesView());
          }
        } else {
          combo = 0;
          $("memCombo").textContent = "1";
          firstPick.el.classList.add("shake-wrong");
          tile.classList.add("shake-wrong");
          const prevEl = firstPick.el;
          setTimeout(() => {
            prevEl.classList.remove("selected", "shake-wrong");
            tile.classList.remove("selected", "shake-wrong");
            firstPick = null;
            busy = false;
          }, 520);
        }
      });
      grid.appendChild(tile);
    });
  }

  // --- GAME 2: TRIVIA CONTRARRELOJ (Streak Rush) ---
  function startTriviaRush(kb) {
    $("gameArenaTitle").textContent = "🔥 Trivia Contrarreloj";
    const pool = AI.shuffleArray(kb.concepts);
    let idx = 0;
    let lives = 3;
    let streak = 0;
    let score = 0;
    let timeLeft = 15;
    const totalRounds = Math.min(8, Math.max(4, pool.length));
    const stage = $("gameArenaStage");

    function renderRound() {
      stopActiveGameTimers();
      if (lives <= 0 || idx >= totalRounds) {
        saveGameHighScore("rush", score);
        stage.innerHTML = `
          <div class="completion-card">
            <div class="completion-emoji">${lives > 0 ? "🏆" : "💥"}</div>
            <h2>${lives > 0 ? "¡Sobreviviste al Contrarreloj!" : "Fin de la partida"}</h2>
            <p class="quiz-final-score">${score} puntos · Mejor racha: ${streak} 🔥</p>
            <div class="empty-actions" style="margin-top:16px;">
              <button class="btn btn-primary" id="replayRushBtn">🔄 Reintentar</button>
              <button class="btn btn-secondary" id="backLobbyRushBtn">Volver a juegos</button>
            </div>
          </div>
        `;
        $("replayRushBtn").addEventListener("click", () => startTriviaRush(kb));
        $("backLobbyRushBtn").addEventListener("click", () => renderGamesView());
        return;
      }

      const item = pool[idx % pool.length];
      const distractors = AI.shuffleArray(
        kb.concepts.filter((c) => c.term !== item.term).map((c) => c.term)
      ).slice(0, 3);
      while (distractors.length < 3) distractors.push(`Opción ${distractors.length + 1}`);
      const options = AI.shuffleArray([item.term, ...distractors]);

      timeLeft = 15;
      stage.innerHTML = `
        <div class="arcade-hud">
          <div class="hud-pill">${"❤️".repeat(lives)}${"🤍".repeat(3 - lives)}</div>
          <div class="hud-pill">🔥 Racha: ${streak}</div>
          <div class="hud-pill highlight">🏆 ${score} pts</div>
          <div class="hud-pill">Ronda ${idx + 1}/${totalRounds}</div>
        </div>
        <div class="rush-timer-track"><div class="rush-timer-fill" id="rushTimerFill" style="width:100%"></div></div>
        <div class="card" style="margin-top:16px;">
          <span class="q-type-badge">¿Qué concepto encaja?</span>
          <h3 class="quiz-q-text">"${escapeHtml(item.definition)}"</h3>
          <div class="quiz-options" id="rushOpts"></div>
        </div>
      `;

      let answered = false;
      const rushOpts = $("rushOpts");
      options.forEach((opt) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "quiz-option-btn";
        btn.textContent = opt;
        btn.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          stopActiveGameTimers();
          const ok = opt === item.term;
          if (ok) {
            streak++;
            score += 100 + timeLeft * 10 + streak * 25;
            btn.classList.add("correct");
          } else {
            lives--;
            streak = 0;
            btn.classList.add("wrong");
            rushOpts.querySelectorAll(".quiz-option-btn").forEach((b) => {
              if (b.textContent === item.term) b.classList.add("correct");
            });
          }
          setTimeout(() => {
            idx++;
            renderRound();
          }, 850);
        });
        rushOpts.appendChild(btn);
      });

      gameState.timerId = setInterval(() => {
        timeLeft -= 0.25;
        const fill = $("rushTimerFill");
        if (fill) fill.style.width = `${Math.max(0, (timeLeft / 15) * 100)}%`;
        if (timeLeft <= 0 && !answered) {
          answered = true;
          stopActiveGameTimers();
          lives--;
          streak = 0;
          ctx.toast(`¡Tiempo agotado! Era "${item.term}"`, "⏰");
          setTimeout(() => {
            idx++;
            renderRound();
          }, 700);
        }
      }, 250);
    }

    renderRound();
  }

  // --- GAME 3: DESCIFRA EL CONCEPTO (Ahorcado de Estudio) ---
  function startConceptScramble(kb) {
    $("gameArenaTitle").textContent = "🔤 Descifra el Concepto";
    const candidates = AI.shuffleArray(
      kb.concepts.filter((c) => {
        const clean = AI.normalizeText(c.term).replace(/\s+/g, "");
        return clean.length >= 3 && clean.length <= 24;
      })
    );
    const list = candidates.length ? candidates : kb.concepts.slice(0, 5);
    let idx = 0;
    let score = 0;
    const total = Math.min(5, list.length);
    const stage = $("gameArenaStage");

    function renderWordRound() {
      if (idx >= total) {
        saveGameHighScore("scramble", score);
        stage.innerHTML = `
          <div class="completion-card">
            <div class="completion-emoji">🔤</div>
            <h2>¡Todos los conceptos descifrados!</h2>
            <p class="quiz-final-score">${score} puntos</p>
            <div class="empty-actions" style="margin-top:16px;">
              <button class="btn btn-primary" id="replayScrBtn">🔄 Jugar otra vez</button>
              <button class="btn btn-secondary" id="backLobbyScrBtn">Volver a juegos</button>
            </div>
          </div>
        `;
        $("replayScrBtn").addEventListener("click", () => startConceptScramble(kb));
        $("backLobbyScrBtn").addEventListener("click", () => renderGamesView());
        return;
      }

      const item = list[idx];
      const rawTarget = item.term.toUpperCase();
      const normTarget = rawTarget.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const guessed = new Set();
      let triesLeft = 6;

      // Reveal non-letter chars automatically
      const alphabet = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ".split("");

      function draw() {
        const displayChars = rawTarget.split("").map((ch, i) => {
          const base = normTarget[i];
          if (!/[A-ZÑ]/.test(base)) return `<span class="word-slot space">${ch === " " ? "&nbsp;" : escapeHtml(ch)}</span>`;
          const revealed = guessed.has(base);
          return `<span class="word-slot ${revealed ? "revealed" : ""}">${revealed ? escapeHtml(ch) : "_"}</span>`;
        });

        const won = normTarget
          .split("")
          .filter((ch) => /[A-ZÑ]/.test(ch))
          .every((ch) => guessed.has(ch));

        const lost = triesLeft <= 0 && !won;

        stage.innerHTML = `
          <div class="arcade-hud">
            <div class="hud-pill">Palabra ${idx + 1}/${total}</div>
            <div class="hud-pill">Intentos: ${"🟢".repeat(triesLeft)}${"⚫".repeat(6 - triesLeft)}</div>
            <div class="hud-pill highlight">🏆 ${score} pts</div>
          </div>
          <div class="card scramble-card">
            <span class="q-type-badge">Pista de tus apuntes</span>
            <p class="scramble-clue">"${escapeHtml(item.definition)}"</p>
            <div class="word-slots-row">${displayChars.join("")}</div>
            ${
              won || lost
                ? `<div class="quiz-feedback ${won ? "correct" : "wrong"}" style="margin:16px auto; max-width:520px;">
                     <strong>${won ? "✅ ¡Lo descifraste!" : `❌ Era: ${escapeHtml(item.term)}`}</strong>
                   </div>
                   <button class="btn btn-primary" id="scrNextBtn">Siguiente concepto →</button>`
                : `<div class="alpha-keyboard" id="alphaKeyboard"></div>
                   <button class="btn btn-ghost btn-sm" id="scrHintBtn" style="margin-top:12px;">💡 Revelar una letra (-20 pts)</button>`
            }
          </div>
        `;

        if (won || lost) {
          if (won) score += 120 + triesLeft * 15;
          $("scrNextBtn").addEventListener("click", () => {
            idx++;
            renderWordRound();
          });
          return;
        }

        const kbWrap = $("alphaKeyboard");
        alphabet.forEach((letter) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "key-btn";
          btn.textContent = letter;
          if (guessed.has(letter)) {
            btn.disabled = true;
            btn.classList.add(normTarget.includes(letter) ? "hit" : "miss");
          }
          btn.addEventListener("click", () => {
            guessed.add(letter);
            if (!normTarget.includes(letter)) triesLeft--;
            draw();
          });
          kbWrap.appendChild(btn);
        });

        $("scrHintBtn").addEventListener("click", () => {
          const unguessed = normTarget.split("").filter((ch) => /[A-ZÑ]/.test(ch) && !guessed.has(ch));
          if (unguessed.length) {
            guessed.add(unguessed[0]);
            score = Math.max(0, score - 20);
            draw();
          }
        });
      }

      draw();
    }

    renderWordRound();
  }

  // ========================================================================
  // 4. AUDIO-CHISME / DYNAMIC STORY STUDIO (REAL HTML5 <audio> MP3 + GEMINI TTS)
  // ========================================================================
  const audioState = {
    currentAudioId: null,
    playing: false,
    paused: false,
    loading: false,
    segIdx: 0,
    rate: 1.05,
    voiceChoice: "es-MX", // 'es-MX' | 'es-ES' | 'es-US' | 'gemini:Aoede' | 'gemini:Kore' | 'gemini:Puck'
    audioEl: null,
    cache: new Map(), // key -> { url, blob, engine }
    runToken: 0,
  };

  function ensureAudiosArray() {
    const data = ctx.getData();
    if (!Array.isArray(data.audios)) data.audios = [];
    return data.audios;
  }

  function getAudioElement() {
    if (!audioState.audioEl) {
      audioState.audioEl = new Audio();
      audioState.audioEl.preload = "auto";
    }
    return audioState.audioEl;
  }

  function populateVoiceChoices() {
    const sel = $("audioVoiceSelect");
    if (!sel) return;
    const prev = audioState.voiceChoice || sel.value || "es-MX";
    const hasGem = Boolean(AI.getApiKey());
    sel.innerHTML = `
      <optgroup label="Voz Español (MP3 en vivo)">
        <option value="es-MX">🇲🇽 Español Latino (Natural)</option>
        <option value="es-ES">🇪🇸 Español España (Natural)</option>
        <option value="es-US">🌎 Español Neutro</option>
      </optgroup>
      <optgroup label="Voz Gemini IA ${hasGem ? "(Conectado)" : "(requiere API Key)"}">
        <option value="gemini:Aoede" ${!hasGem ? "disabled" : ""}>✨ Gemini Aoede (Expresiva)</option>
        <option value="gemini:Kore" ${!hasGem ? "disabled" : ""}>✨ Gemini Kore (Clara)</option>
        <option value="gemini:Puck" ${!hasGem ? "disabled" : ""}>✨ Gemini Puck (Dinámica)</option>
      </optgroup>
    `;
    if (Array.from(sel.options).some((o) => o.value === prev && !o.disabled)) {
      sel.value = prev;
      audioState.voiceChoice = prev;
    } else {
      sel.value = "es-MX";
      audioState.voiceChoice = "es-MX";
    }
  }

  function getSegmentTtsOptions(seg) {
    const choice = audioState.voiceChoice || "es-MX";
    if (choice.startsWith("gemini:") && AI.getApiKey()) {
      return { useGeminiVoice: true, geminiVoice: choice.split(":")[1] || "Aoede", role: seg.role, lang: "es-MX" };
    }
    // In 2-voice podcast mode, alternate Latino and Spain accents so Host A & Host B sound distinct!
    let lang = choice;
    if (seg.role === "hostB") {
      lang = choice === "es-ES" ? "es-MX" : "es-ES";
    }
    return { useGeminiVoice: false, lang, role: seg.role };
  }

  async function fetchSegmentAudio(audioId, idx, seg) {
    const opts = getSegmentTtsOptions(seg);
    const key = `${audioId}:${idx}:${opts.useGeminiVoice ? opts.geminiVoice : opts.lang}:${opts.role}`;
    if (audioState.cache.has(key)) return audioState.cache.get(key);
    const result = await AI.synthesizeSpeechAudio(seg.text, opts);
    if (result) audioState.cache.set(key, result);
    return result;
  }

  function stopSpeech() {
    audioState.runToken++;
    audioState.playing = false;
    audioState.paused = false;
    audioState.loading = false;
    if (audioState.audioEl) {
      audioState.audioEl.onended = null;
      audioState.audioEl.ontimeupdate = null;
      audioState.audioEl.onerror = null;
      audioState.audioEl.pause();
      try { audioState.audioEl.currentTime = 0; } catch (_) {}
    }
    if ("speechSynthesis" in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    updateAudioPlayerChrome();
  }

  async function speakSegment(idx) {
    const data = ctx.getData();
    const audio = (data.audios || []).find((a) => a.id === audioState.currentAudioId);
    if (!audio || !audio.segments.length) return;

    if (idx >= audio.segments.length) {
      stopSpeech();
      audioState.segIdx = 0;
      renderAudioTranscript();
      ctx.toast("¡Audio-Historia terminada!", "🎧");
      return;
    }

    stopSpeech();
    const myToken = audioState.runToken;
    audioState.segIdx = idx;
    audioState.playing = true;
    audioState.paused = false;
    audioState.loading = true;
    updateAudioPlayerChrome();
    renderAudioTranscript();

    const seg = audio.segments[idx];
    const synth = await fetchSegmentAudio(audio.id, idx, seg);
    if (myToken !== audioState.runToken) return; // cancelled while loading

    if (synth && synth.url) {
      audioState.loading = false;
      const el = getAudioElement();
      el.src = synth.url;
      el.playbackRate = audioState.rate;
      el.volume = 1.0;

      // Prefetch next segment in the background for seamless transitions!
      if (idx + 1 < audio.segments.length) {
        fetchSegmentAudio(audio.id, idx + 1, audio.segments[idx + 1]).catch(() => {});
      }

      el.ontimeupdate = () => {
        if (myToken !== audioState.runToken) return;
        const segRatio = el.duration ? el.currentTime / el.duration : 0;
        const overallPct = Math.min(100, Math.round(((idx + segRatio) / audio.segments.length) * 100));
        const fill = $("audioProgressFill");
        if (fill) fill.style.width = `${overallPct}%`;
      };

      el.onended = () => {
        if (myToken === audioState.runToken && audioState.playing && !audioState.paused) {
          speakSegment(idx + 1);
        }
      };

      el.onerror = () => {
        if (myToken !== audioState.runToken) return;
        audioState.playing = false;
        updateAudioPlayerChrome();
        ctx.toast("Error al reproducir el bloque de audio.", "⚠️");
      };

      try {
        await el.play();
        const engineBadge = $("audioEngineStatus");
        if (engineBadge) {
          engineBadge.textContent = synth.engine.startsWith("gemini") ? `✨ ${synth.engine}` : "🔊 Audio MP3 activo";
        }
        updateAudioPlayerChrome();
      } catch (err) {
        audioState.playing = false;
        audioState.loading = false;
        updateAudioPlayerChrome();
        ctx.toast("Pulsa ▶ Reproducir para activar el sonido del navegador.", "🔊");
      }
      return;
    }

    // Fallback: browser Web Speech API (with Chrome cancel+delay bug fix)
    audioState.loading = false;
    if ("speechSynthesis" in window && window.speechSynthesis.getVoices().length > 0) {
      const utter = new SpeechSynthesisUtterance(seg.text);
      utter.lang = "es-ES";
      utter.rate = audioState.rate;
      utter.onend = () => {
        if (myToken === audioState.runToken && audioState.playing && !audioState.paused) {
          speakSegment(idx + 1);
        }
      };
      setTimeout(() => {
        if (myToken === audioState.runToken) window.speechSynthesis.speak(utter);
      }, 80);
      updateAudioPlayerChrome();
    } else {
      audioState.playing = false;
      updateAudioPlayerChrome();
      ctx.toast("Para escuchar audio MP3 abre KnowSpace con iniciar-knowspace.bat (http://localhost:8765/) o conecta Gemini IA.", "🔊");
    }
  }

  function toggleAudioPlayPause() {
    if (audioState.loading) return;
    if (!audioState.playing) {
      speakSegment(audioState.segIdx || 0);
      return;
    }
    const el = audioState.audioEl;
    if (el && el.src) {
      if (audioState.paused) {
        el.play().catch(() => {});
        audioState.paused = false;
      } else {
        el.pause();
        audioState.paused = true;
      }
    } else if ("speechSynthesis" in window) {
      if (audioState.paused) {
        window.speechSynthesis.resume();
        audioState.paused = false;
      } else {
        window.speechSynthesis.pause();
        audioState.paused = true;
      }
    }
    updateAudioPlayerChrome();
  }

  function updateAudioPlayerChrome() {
    const playBtn = $("audioPlayPauseBtn");
    const wave = $("audioWaveform");
    if (playBtn) {
      if (audioState.loading) playBtn.textContent = "⏳ Generando voz...";
      else playBtn.textContent = audioState.playing && !audioState.paused ? "⏸ Pausar" : "▶ Reproducir";
    }
    if (wave) {
      wave.classList.toggle("active", audioState.playing && !audioState.paused && !audioState.loading);
    }
  }

  function renderAudioTranscript() {
    const data = ctx.getData();
    const audio = (data.audios || []).find((a) => a.id === audioState.currentAudioId);
    const list = $("audioTranscriptList");
    if (!audio || !list) return;

    const pct = audio.segments.length ? Math.round(((audioState.segIdx) / audio.segments.length) * 100) : 0;
    if (!audioState.playing) $("audioProgressFill").style.width = `${pct}%`;
    $("audioSegmentCounter").textContent = `Parte ${Math.min(audioState.segIdx + 1, audio.segments.length)} de ${audio.segments.length}`;

    list.innerHTML = audio.segments
      .map((seg, i) => {
        const isCurrent = i === audioState.segIdx && audioState.playing;
        return `
          <div class="audio-seg-card ${isCurrent ? "speaking" : ""} ${seg.role === "hostB" ? "host-b" : ""}" data-seg-idx="${i}">
            <div class="audio-seg-head">
              <span class="audio-speaker-pill">${seg.role === "hostB" ? "🎙️" : "🗣️"} ${escapeHtml(seg.speaker)}</span>
              <span class="muted-xs">${escapeHtml(seg.sectionTitle || "")}</span>
            </div>
            <p class="audio-seg-text">${escapeHtml(seg.text)}</p>
          </div>
        `;
      })
      .join("");

    list.querySelectorAll(".audio-seg-card").forEach((card) => {
      card.addEventListener("click", () => speakSegment(Number(card.dataset.segIdx)));
    });
  }

  async function downloadFullAudioMp3() {
    const data = ctx.getData();
    const audio = (data.audios || []).find((a) => a.id === audioState.currentAudioId);
    if (!audio || !audio.segments.length) return;
    const btn = $("audioDownloadMp3Btn");
    if (btn) { btn.disabled = true; btn.textContent = "⏳ Preparando MP3..."; }
    try {
      const blobs = [];
      for (let i = 0; i < audio.segments.length; i++) {
        const synth = await fetchSegmentAudio(audio.id, i, audio.segments[i]);
        if (synth?.blob) blobs.push(synth.blob);
      }
      if (!blobs.length) {
        ctx.toast("No se pudo generar el archivo de audio.", "⚠️");
        return;
      }
      const isWav = blobs[0].type.includes("wav");
      const merged = new Blob(blobs, { type: blobs[0].type || "audio/mpeg" });
      const url = URL.createObjectURL(merged);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audio-${audio.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.${isWav ? "wav" : "mp3"}`;
      a.click();
      URL.revokeObjectURL(url);
      ctx.toast("¡Audio descargado!", "🎧");
    } catch (_) {
      ctx.toast("Error al descargar el audio.", "⚠️");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "⬇ Audio"; }
    }
  }

  function renderAudioStudioView(preselectNoteId = null) {
    const data = ctx.getData();
    const audios = ensureAudiosArray();
    populateVoiceChoices();

    const sel = $("audioNoteSelect");
    const prev = sel.value;
    sel.innerHTML = data.notes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.title)} (${escapeHtml(ctx.getSubject(n.subjectId).name)})</option>`)
      .join("");
    if (preselectNoteId && data.notes.some((n) => n.id === preselectNoteId)) sel.value = preselectNoteId;
    else if (prev && data.notes.some((n) => n.id === prev)) sel.value = prev;

    const lib = $("savedAudiosList");
    if (!audios.length) {
      lib.innerHTML = `<p class="muted-sm">Todavía no has generado ningún audio. Elige un apunte y un estilo (como <strong>Modo Chisme ☕</strong>) y pulsa Crear Audio-Historia.</p>`;
      $("audioPlayerCard").classList.add("hidden");
      return;
    }

    if (!audioState.currentAudioId || !audios.some((a) => a.id === audioState.currentAudioId)) {
      audioState.currentAudioId = audios[0].id;
    }

    const styleEmoji = { chisme: "☕", historia: "🎬", podcast: "🎙️", express: "⚡" };
    lib.innerHTML = audios
      .map(
        (a) => `
          <div class="saved-audio-chip ${a.id === audioState.currentAudioId ? "active" : ""}" data-audio-id="${escapeHtml(a.id)}">
            <span>${styleEmoji[a.style] || "🎧"} ${escapeHtml(a.title)}</span>
            <button type="button" class="icon-btn danger" data-del-audio="${escapeHtml(a.id)}" title="Eliminar audio">✕</button>
          </div>
        `
      )
      .join("");

    lib.querySelectorAll(".saved-audio-chip").forEach((el) => {
      el.addEventListener("click", (e) => {
        const del = e.target.closest("[data-del-audio]");
        if (del) {
          e.stopPropagation();
          stopSpeech();
          const delId = del.dataset.delAudio;
          data.audios = data.audios.filter((a) => a.id !== delId);
          if (audioState.currentAudioId === delId) audioState.currentAudioId = null;
          ctx.persist();
          renderAudioStudioView();
          return;
        }
        stopSpeech();
        audioState.currentAudioId = el.dataset.audioId;
        audioState.segIdx = 0;
        renderAudioStudioView();
      });
    });

    const activeAudio = audios.find((a) => a.id === audioState.currentAudioId);
    if (activeAudio) {
      $("audioPlayerCard").classList.remove("hidden");
      const styleNames = {
        chisme: "☕ Modo Chisme",
        historia: "🎬 Historia Dinámica",
        podcast: "🎙️ Podcast a 2 voces",
        express: "⚡ Resumen Express",
      };
      $("audioNowStyleBadge").textContent = styleNames[activeAudio.style] || "🎧 Audio";
      $("audioNowTitle").textContent = activeAudio.title;
      updateAudioPlayerChrome();
      renderAudioTranscript();
    }
  }

  async function generateNewAudio() {
    const data = ctx.getData();
    const note = data.notes.find((n) => n.id === $("audioNoteSelect").value);
    if (!note) {
      ctx.toast("Selecciona un apunte primero.", "⚠️");
      return;
    }
    const style = document.querySelector('input[name="audioStyleRadio"]:checked')?.value || "chisme";
    const btn = $("generateAudioBtn");
    btn.disabled = true;
    btn.textContent = "✨ Creando guion dinámico...";

    try {
      stopSpeech();
      const segments = await AI.generateAudioScript(note, style);
      const newAudio = {
        id: `aud-${Date.now().toString(36)}`,
        noteId: note.id,
        title: note.title,
        style,
        createdAt: Date.now(),
        segments,
      };
      ensureAudiosArray().unshift(newAudio);
      audioState.currentAudioId = newAudio.id;
      audioState.segIdx = 0;
      ctx.persist();
      renderAudioStudioView();
      ctx.toast("¡Audio-Historia lista! Pulsa ▶ Reproducir para escucharla.", "🎧");
    } catch (err) {
      ctx.toast("Error al generar el guion de audio.", "⚠️");
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ Crear Audio-Historia";
    }
  }

  // ========================================================================
  // 5. TUTOR GEMINI INTERACTIVE CHAT (EXPLAIN TOPICS + CREATE QUIZZES)
  // ========================================================================
  const chatState = {
    messages: [], // { id, role:'user'|'assistant', text, model?, imageDataUrl?, quizId?, quizTitle?, quizCount? }
    noteId: "",
    pendingImageUrl: null,
    sending: false,
  };

  function renderChatView(preselectNoteId = null) {
    const data = ctx.getData();
    const sel = $("chatNoteSelect");
    if (!sel) return;

    if (preselectNoteId !== null) chatState.noteId = preselectNoteId || "";
    sel.innerHTML =
      `<option value="">🌐 Tema libre (cualquier materia)</option>` +
      data.notes
        .map((n) => `<option value="${escapeHtml(n.id)}">📄 ${escapeHtml(n.title)} (${escapeHtml(ctx.getSubject(n.subjectId).name)})</option>`)
        .join("");
    sel.value = chatState.noteId && data.notes.some((n) => n.id === chatState.noteId) ? chatState.noteId : "";

    updateChatEngineBadge();
    renderChatMessages();
  }

  function updateChatEngineBadge() {
    const badge = $("chatGeminiStatusBtn");
    if (!badge) return;
    if (AI.getApiKey()) {
      badge.className = "btn btn-secondary btn-sm chat-status-pill connected";
      badge.innerHTML = `<span class="status-dot ok"></span> ✨ ${escapeHtml(AI.getActiveModelName())}`;
    } else {
      badge.className = "btn btn-secondary btn-sm chat-status-pill";
      badge.innerHTML = `<span class="status-dot"></span> 🔑 Conectar Gemini IA`;
    }
  }

  function renderChatMessages() {
    const host = $("chatMessagesList");
    if (!host) return;
    const { renderMarkdown } = window.KnowMarkdown;

    if (!chatState.messages.length) {
      const data = ctx.getData();
      const note = data.notes.find((n) => n.id === chatState.noteId);
      host.innerHTML = `
        <div class="chat-welcome">
          <div class="chat-welcome-icon">✨</div>
          <h2>¡Hola! Soy tu Tutor Gemini</h2>
          <p>${
            note
              ? `Estoy listo para ayudarte con <strong>${escapeHtml(note.title)}</strong>. Pídeme que te explique cualquier concepto, te ponga ejemplos o te cree un quiz personalizado.`
              : "Escríbeme sobre cualquier tema que quieras aprender, selecciona uno de tus apuntes arriba o pídeme que cree un quiz interactivo."
          }</p>
        </div>
      `;
      return;
    }

    host.innerHTML = chatState.messages
      .map((m) => {
        const isUser = m.role === "user";
        const bodyHtml = isUser ? `<p>${escapeHtml(m.text).replace(/\n/g, "<br>")}</p>` : renderMarkdown(m.text);
        const imgHtml = m.imageDataUrl ? `<img class="chat-msg-img" src="${m.imageDataUrl}" alt="Imagen adjunta" />` : "";
        const quizCardHtml = m.quizId
          ? `
            <div class="chat-quiz-card">
              <div>
                <strong>📝 ${escapeHtml(m.quizTitle || "Quiz generado")}</strong>
                <div class="muted-xs">${m.quizCount || 5} preguntas interactivas listas para jugar</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-chat-play-quiz="${escapeHtml(m.quizId)}">▶ Jugar Quiz ahora</button>
            </div>
          `
          : "";
        const actionsHtml = !isUser
          ? `
            <div class="chat-msg-footer">
              <span class="muted-xs">✨ ${escapeHtml(m.model || "Tutor")}</span>
              <button type="button" class="link-btn muted-xs" data-save-msg-note="${escapeHtml(m.id)}">💾 Guardar como apunte</button>
            </div>
          `
          : "";

        return `
          <div class="chat-bubble ${isUser ? "user" : "assistant"}">
            ${imgHtml}
            <div class="markdown-body chat-bubble-content">${bodyHtml}</div>
            ${quizCardHtml}
            ${actionsHtml}
          </div>
        `;
      })
      .join("");

    host.querySelectorAll("[data-chat-play-quiz]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (ctx.playQuizById) ctx.playQuizById(btn.dataset.chatPlayQuiz);
      });
    });

    host.querySelectorAll("[data-save-msg-note]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const msg = chatState.messages.find((m) => m.id === btn.dataset.saveMsgNote);
        if (msg && ctx.saveTextAsNote) {
          const data = ctx.getData();
          const baseNote = data.notes.find((n) => n.id === chatState.noteId);
          ctx.saveTextAsNote({
            title: baseNote ? `Explicación Gemini: ${baseNote.title}` : "Explicación de Tutor Gemini",
            subjectId: baseNote?.subjectId || data.subjects[0]?.id || "",
            content: msg.text,
          });
        }
      });
    });

    host.scrollTop = host.scrollHeight;
  }

  async function handleSendChat(overrideText = null, forceQuiz = false) {
    if (chatState.sending) return;
    const input = $("chatTextInput");
    const userText = (overrideText !== null ? overrideText : input.value).trim();
    if (!userText && !chatState.pendingImageUrl) return;

    const data = ctx.getData();
    const note = data.notes.find((n) => n.id === chatState.noteId) || null;
    const imgUrl = chatState.pendingImageUrl;

    chatState.messages.push({
      id: `cm-${Date.now()}-u`,
      role: "user",
      text: userText || "Analiza y explícame esta imagen",
      imageDataUrl: imgUrl,
    });

    if (overrideText === null) input.value = "";
    chatState.pendingImageUrl = null;
    $("chatImagePreviewChip")?.classList.add("hidden");
    chatState.sending = true;

    const sendBtn = $("chatSendBtn");
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Pensando..."; }
    renderChatMessages();

    // Add live streaming assistant bubble immediately
    const host = $("chatMessagesList");
    const streamEl = document.createElement("div");
    streamEl.className = "chat-bubble assistant typing";
    streamEl.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span> Gemini está respondiendo...`;
    host.appendChild(streamEl);
    host.scrollTop = host.scrollHeight;

    try {
      const { renderMarkdown } = window.KnowMarkdown;
      const res = await AI.sendTutorChat({
        history: chatState.messages.slice(0, -1),
        userText,
        note,
        imageDataUrl: imgUrl,
        forceQuiz,
        onStream: (partialText) => {
          streamEl.classList.remove("typing");
          streamEl.innerHTML = `<div class="markdown-body chat-bubble-content">${renderMarkdown(partialText)}</div>`;
          host.scrollTop = host.scrollHeight;
        },
      });

      let savedQuizId = null;
      let savedQuizTitle = null;
      let savedQuizCount = 0;

      if (res.generatedQuiz && res.generatedQuiz.questions?.length) {
        savedQuizId = `quiz-${Date.now().toString(36)}`;
        savedQuizTitle = res.generatedQuiz.title;
        savedQuizCount = res.generatedQuiz.questions.length;
        data.quizzes.unshift({
          id: savedQuizId,
          title: savedQuizTitle,
          subjectId: res.generatedQuiz.subjectId || data.subjects[0]?.id || "",
          noteId: res.generatedQuiz.noteId || null,
          bestScore: null,
          attempts: 0,
          questions: res.generatedQuiz.questions,
        });
        ctx.persist();
      }

      chatState.messages.push({
        id: `cm-${Date.now()}-a`,
        role: "assistant",
        text: res.reply,
        model: res.model,
        quizId: savedQuizId,
        quizTitle: savedQuizTitle,
        quizCount: savedQuizCount,
      });
      updateChatEngineBadge();
    } catch (err) {
      chatState.messages.push({
        id: `cm-${Date.now()}-err`,
        role: "assistant",
        text: `⚠️ Ocurrió un error al consultar Gemini: \`${err.message || "verifica tu API Key"}\`. Puedes revisar tu configuración en **✨ IA**.`,
        model: "Sistema",
      });
    } finally {
      chatState.sending = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = "Enviar ➤"; }
      renderChatMessages();
    }
  }

  // ========================================================================
  // INIT & BINDINGS
  // ========================================================================
  function init(appContext) {
    ctx = appContext;

    // Path buttons
    $("createPathBtn")?.addEventListener("click", () => {
      const data = ctx.getData();
      const note = data.notes.find((n) => n.id === $("pathNoteSelect").value);
      if (!note) return;
      const stepsCount = Number($("pathStepsCountSelect").value) || 5;
      const newPath = AI.generateLearningPath(note, stepsCount);
      ensurePathsArray();
      const existingIdx = data.paths.findIndex((p) => p.noteId === note.id);
      if (existingIdx >= 0) data.paths[existingIdx] = newPath;
      else data.paths.unshift(newPath);
      pathState.activePathId = newPath.id;
      ctx.persist();
      renderPathView();
      ctx.toast(`¡Camino de ${stepsCount} pasos creado para "${note.title}"!`, "🗺️");
    });

    $("exitPathLessonBtn")?.addEventListener("click", () => renderPathView());
    $("pathDoneBackBtn")?.addEventListener("click", () => renderPathView());
    $("pathRetryStepBtn")?.addEventListener("click", () => {
      const data = ctx.getData();
      const path = data.paths.find((p) => p.id === pathState.activePathId);
      if (path) startPathStep(path, pathState.activeStepIdx);
    });

    // Games buttons
    document.querySelectorAll("[data-launch-game]").forEach((btn) => {
      btn.addEventListener("click", () => launchGame(btn.dataset.launchGame));
    });
    $("exitGameArenaBtn")?.addEventListener("click", () => renderGamesView());

    // Audio Studio buttons
    $("generateAudioBtn")?.addEventListener("click", generateNewAudio);
    $("audioPlayPauseBtn")?.addEventListener("click", toggleAudioPlayPause);
    $("audioStopBtn")?.addEventListener("click", () => {
      stopSpeech();
      audioState.segIdx = 0;
      renderAudioTranscript();
    });
    $("audioPrevSegBtn")?.addEventListener("click", () => speakSegment(Math.max(0, audioState.segIdx - 1)));
    $("audioNextSegBtn")?.addEventListener("click", () => speakSegment(audioState.segIdx + 1));
    $("audioSpeedSelect")?.addEventListener("change", (e) => {
      audioState.rate = Number(e.target.value) || 1.0;
      if (audioState.audioEl) audioState.audioEl.playbackRate = audioState.rate;
    });
    $("audioVoiceSelect")?.addEventListener("change", (e) => {
      audioState.voiceChoice = e.target.value;
      if (audioState.playing && !audioState.paused) speakSegment(audioState.segIdx);
    });
    $("audioDownloadMp3Btn")?.addEventListener("click", downloadFullAudioMp3);
    $("audioDownloadScriptBtn")?.addEventListener("click", () => {
      const data = ctx.getData();
      const audio = (data.audios || []).find((a) => a.id === audioState.currentAudioId);
      if (!audio) return;
      const txt = audio.segments.map((s) => `[${s.sectionTitle} — ${s.speaker}]\n${s.text}`).join("\n\n");
      const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `guion-${audio.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
      a.click();
      URL.revokeObjectURL(url);
      ctx.toast("Guion descargado (.txt)", "📄");
    });

    // Tutor Gemini Chat bindings
    $("chatNoteSelect")?.addEventListener("change", (e) => {
      chatState.noteId = e.target.value;
      renderChatMessages();
    });
    $("chatClearBtn")?.addEventListener("click", () => {
      chatState.messages = [];
      renderChatMessages();
    });
    $("chatGeminiStatusBtn")?.addEventListener("click", () => {
      if (ctx.openAiSettings) ctx.openAiSettings();
    });
    $("chatSendBtn")?.addEventListener("click", () => handleSendChat());
    $("chatQuickQuizBtn")?.addEventListener("click", () => {
      const data = ctx.getData();
      const note = data.notes.find((n) => n.id === chatState.noteId);
      const prompt = $("chatTextInput").value.trim() || (note ? `Crea un quiz variado de 5 preguntas sobre ${note.title}` : "Crea un quiz variado de 5 preguntas de cultura científica");
      handleSendChat(prompt, true);
      $("chatTextInput").value = "";
    });
    $("chatTextInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSendChat();
      }
    });
    document.querySelectorAll("[data-chat-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isQuiz = btn.dataset.chatForceQuiz === "1";
        handleSendChat(btn.dataset.chatPrompt, isQuiz);
      });
    });
    $("chatAttachImgBtn")?.addEventListener("click", () => $("chatImageInput")?.click());
    $("chatImageInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const url = await window.KnowStorage.readFileAsDataURL(file);
      chatState.pendingImageUrl = url;
      $("chatImagePreviewName").textContent = file.name;
      $("chatImagePreviewChip").classList.remove("hidden");
      e.target.value = "";
    });
    $("chatRemoveImgBtn")?.addEventListener("click", () => {
      chatState.pendingImageUrl = null;
      $("chatImagePreviewChip").classList.add("hidden");
    });
  }

  global.KnowStudyExtras = {
    init,
    renderInteractiveQuestion,
    renderPathView,
    renderGamesView,
    renderAudioStudioView,
    renderChatView,
    updateChatEngineBadge,
    populateVoiceChoices,
    stopSpeech,
    stopActiveGameTimers,
  };
})(window);

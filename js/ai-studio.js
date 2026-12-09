/* ==========================================================================
   KnowSpace — Smart Study & Gemini AI Studio Engine (V3)
   - Auto-selects the best available Gemini model (3.8 / 3.x / 2.5 Pro / Flash)
   - Vision OCR + Key Points + Complementary Info
   - 6-Type Customizable Quiz Generator
   - Tutor Gemini Interactive Chat (Explanations + Instant Playable Quizzes)
   - Real Audible TTS Engine (Gemini Native TTS + Local Server MP3 + Fallback)
   ========================================================================== */

(function (global) {
  "use strict";

  const GEMINI_KEY_STORAGE = "knowspace_gemini_api_key_v1";
  const GEMINI_MODEL_STORAGE = "knowspace_gemini_model_v1";
  const FAST_MODEL_CACHE_KEY = "knowspace_fast_model_cache_v1";
  const FAST_MODEL_CHAIN = [
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-2.5-pro",
  ];
  const MODEL_FALLBACK_CHAIN = [
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
    "gemini-2.0-flash",
  ];
  const TTS_MODEL_CHAIN = [
    "gemini-3.8-flash-tts",
    "gemini-3.1-flash-tts-preview",
    "gemini-2.5-flash-preview-tts",
  ];

  let discoveredBestModel = (() => {
    try { return localStorage.getItem(FAST_MODEL_CACHE_KEY) || null; } catch (_) { return null; }
  })();

  const STOPWORDS = new Set([
    "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "a", "en", "con", "por",
    "para", "que", "se", "su", "sus", "es", "son", "fue", "fueron", "ser", "esta", "este", "estos",
    "estas", "como", "mas", "pero", "si", "no", "lo", "le", "les", "o", "y", "e", "ni", "entre",
    "sobre", "desde", "hasta", "hacia", "sin", "tambien", "muy", "cada", "todo", "toda", "todos",
    "todas", "cual", "cuando", "donde", "quien", "porque", "mediante", "traves", "durante", "puede",
    "pueden", "tiene", "tienen", "hace", "hacen", "parte", "forma", "principal", "general", "cualquier",
  ]);

  function getApiKey() {
    try { return (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim(); } catch (_) { return ""; }
  }

  function setApiKey(key) {
    discoveredBestModel = null;
    try {
      localStorage.removeItem(FAST_MODEL_CACHE_KEY);
      if (key && key.trim()) localStorage.setItem(GEMINI_KEY_STORAGE, key.trim());
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch (_) {}
  }

  function getPreferredModel() {
    try { return (localStorage.getItem(GEMINI_MODEL_STORAGE) || "auto").trim() || "auto"; } catch (_) { return "auto"; }
  }

  function setPreferredModel(model) {
    discoveredBestModel = null;
    try { localStorage.setItem(GEMINI_MODEL_STORAGE, (model || "auto").trim()); } catch (_) {}
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function cleanInlineMd(text) {
    return String(text || "")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/==([^=]+)==/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .trim();
  }

  // ========================================================================
  // 1. GEMINI MODEL DISCOVERY & RESILIENT MULTI-MODEL CALLER
  // ========================================================================
  function scoreModelName(id) {
    const m = id.toLowerCase();
    if (/embedding|imagen|veo|aqa|tts|live|audio|robotics|computer/.test(m)) return -100;
    if (!m.startsWith("gemini-")) return -100;
    let score = 0;
    if (m.includes("gemini-4")) score += 500;
    else if (m.includes("gemini-3.8")) score += 450;
    else if (m.includes("gemini-3.6")) score += 430;
    else if (m.includes("gemini-3")) score += 400;
    else if (m.includes("gemini-2.5")) score += 320;
    else if (m.includes("gemini-2.0")) score += 220;
    else score += 100;

    if (m.includes("pro") || m.includes("carbon") || m.includes("argon")) score += 40;
    if (m.includes("flash") || m.includes("neon")) score += 25;
    if (m.includes("lite")) score -= 20;
    if (m.includes("exp") || m.includes("preview")) score -= 8;
    return score;
  }

  async function listAvailableModels(apiKey = getApiKey()) {
    if (!apiKey) return [];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (j?.error?.message) detail = j.error.message;
      } catch (_) {}
      throw new Error(detail);
    }
    const json = await res.json();
    const usable = (json.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => String(m.name || "").replace(/^models\//, ""))
      .filter((id) => scoreModelName(id) > 0)
      .sort((a, b) => scoreModelName(b) - scoreModelName(a));
    if (usable.length) discoveredBestModel = usable[0];
    return usable;
  }

  function getCandidateModels(preferFast = false) {
    const pref = getPreferredModel();
    const list = [];
    if (preferFast) {
      if (pref && pref !== "auto" && /flash|lite|neon/i.test(pref)) list.push(pref);
      if (discoveredBestModel && /flash|lite|neon/i.test(discoveredBestModel) && !list.includes(discoveredBestModel)) {
        list.push(discoveredBestModel);
      }
      FAST_MODEL_CHAIN.forEach((m) => { if (!list.includes(m)) list.push(m); });
      if (pref && pref !== "auto" && !list.includes(pref)) list.push(pref);
      return list;
    }
    if (pref && pref !== "auto") list.push(pref);
    if (discoveredBestModel && !list.includes(discoveredBestModel)) list.push(discoveredBestModel);
    MODEL_FALLBACK_CHAIN.forEach((m) => {
      if (!list.includes(m)) list.push(m);
    });
    return list;
  }

  async function fetchWithTimeout(url, options, timeoutMs = 15000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function callGemini({
    contents,
    systemInstruction = "",
    expectJson = false,
    temperature = 0.7,
    preferFast = false,
    timeoutMs = 18000,
    maxOutputTokens = null,
    disableThinking = false,
  }) {
    const key = getApiKey();
    if (!key) return null;

    const candidates = getCandidateModels(preferFast);
    let lastError = null;

    for (const model of candidates) {
      const genCfg = {
        temperature,
        ...(expectJson ? { responseMimeType: "application/json" } : {}),
        ...(maxOutputTokens ? { maxOutputTokens } : {}),
      };
      // Zero thinking budget makes Gemini 2.5 Flash respond in <1s for chat & grading!
      if (disableThinking && /gemini-2\.5-flash/i.test(model)) {
        genCfg.thinkingConfig = { thinkingBudget: 0 };
      }

      const body = { contents, generationConfig: genCfg };
      if (systemInstruction) {
        body.systemInstruction = { parts: [{ text: systemInstruction }] };
      }

      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
          timeoutMs
        );

        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try {
            const j = await res.json();
            if (j?.error?.message) msg = j.error.message;
          } catch (_) {}
          lastError = new Error(`${model}: ${msg}`);
          if (res.status === 404 || res.status === 400 || res.status === 503 || res.status === 429) {
            continue;
          }
          throw lastError;
        }

        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        if (!text) {
          lastError = new Error(`${model}: respuesta vacía`);
          continue;
        }
        discoveredBestModel = model;
        try { localStorage.setItem(FAST_MODEL_CACHE_KEY, model); } catch (_) {}
        if (expectJson) {
          const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
          return { data: JSON.parse(cleaned), model };
        }
        return { text, model };
      } catch (err) {
        lastError = err?.name === "AbortError" ? new Error("Tiempo de espera agotado") : err;
        if (err?.name === "AbortError") break;
      }
    }
    throw lastError || new Error("No se pudo conectar con Gemini.");
  }

  // Real-time SSE streaming for instant chat feel (~0.5s time-to-first-token!)
  async function streamGemini({ contents, systemInstruction = "", temperature = 0.65, maxOutputTokens = 900, onChunk = () => {} }) {
    const key = getApiKey();
    if (!key) return null;

    const candidates = getCandidateModels(true);
    let lastError = null;

    for (const model of candidates) {
      const genCfg = { temperature, maxOutputTokens };
      if (/gemini-2\.5-flash/i.test(model)) {
        genCfg.thinkingConfig = { thinkingBudget: 0 };
      }
      const body = { contents, generationConfig: genCfg };
      if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };

      try {
        const res = await fetchWithTimeout(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
          18000
        );

        if (!res.ok) {
          if (res.status === 404 || res.status === 400 || res.status === 503 || res.status === 429) continue;
          throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body?.getReader();
        if (!reader) {
          // Fallback to non-stream if browser blocks readable stream
          return await callGemini({ contents, systemInstruction, temperature, preferFast: true, disableThinking: true, maxOutputTokens });
        }

        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let fullText = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const parsed = JSON.parse(payload);
              const piece = parsed?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
              if (piece) {
                fullText += piece;
                onChunk(fullText, model);
              }
            } catch (_) {}
          }
        }

        if (fullText) {
          discoveredBestModel = model;
          try { localStorage.setItem(FAST_MODEL_CACHE_KEY, model); } catch (_) {}
          return { text: fullText, model };
        }
      } catch (err) {
        lastError = err;
        if (err?.name === "AbortError") break;
      }
    }
    throw lastError || new Error("No se pudo conectar con Gemini.");
  }

  async function callGeminiSimple(prompt, imageDataUrl = null, expectJson = false, temperature = 0.7) {
    const parts = [{ text: prompt }];
    if (imageDataUrl && imageDataUrl.startsWith("data:")) {
      const m = imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
    }
    const result = await callGemini({ contents: [{ role: "user", parts }], expectJson, temperature });
    if (!result) return null;
    return expectJson ? result.data : result.text;
  }

  async function testGeminiConnection(testKey = getApiKey()) {
    if (!testKey) return { ok: false, message: "Ingresa una API Key de Gemini primero." };
    try {
      const prevKey = getApiKey();
      setApiKey(testKey);
      const models = await listAvailableModels(testKey);
      const probe = await callGemini({
        contents: [{ role: "user", parts: [{ text: "Responde únicamente con: OK" }] }],
        temperature: 0.1,
      });
      if (!prevKey && testKey) setApiKey(testKey);
      return {
        ok: true,
        activeModel: probe.model,
        models: models.slice(0, 12),
        message: `Conectado correctamente usando ${probe.model}`,
      };
    } catch (err) {
      return { ok: false, message: err.message || "Error al conectar con Gemini." };
    }
  }

  // ========================================================================
  // 2. REAL AUDIBLE TTS ENGINE (Gemini Native TTS + Local Server MP3)
  // ========================================================================
  function base64ToUint8Array(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function wrapPcm16AsWav(pcmBytes, sampleRate = 24000, numChannels = 1) {
    const buffer = new ArrayBuffer(44 + pcmBytes.length);
    const view = new DataView(buffer);
    const writeStr = (off, s) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + pcmBytes.length, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, pcmBytes.length, true);
    new Uint8Array(buffer, 44).set(pcmBytes);
    return new Blob([buffer], { type: "audio/wav" });
  }

  async function synthesizeWithGeminiTts(text, voiceName = "Aoede") {
    const key = getApiKey();
    if (!key) return null;

    for (const model of TTS_MODEL_CHAIN) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `Lee en voz alta en español natural, expresivo y dinámico: ${text}` }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
              },
            }),
          }
        );
        if (!res.ok) continue;
        const json = await res.json();
        const part = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!part) continue;
        const mime = String(part.inlineData.mimeType || "").toLowerCase();
        const rawBytes = base64ToUint8Array(part.inlineData.data);
        let blob;
        if (mime.includes("wav") || mime.includes("mp3") || mime.includes("mpeg") || mime.includes("ogg")) {
          blob = new Blob([rawBytes], { type: part.inlineData.mimeType });
        } else {
          // Raw L16 PCM from Gemini TTS -> wrap with WAV header
          const rateMatch = mime.match(/rate=(\d+)/);
          const rate = rateMatch ? Number(rateMatch[1]) : 24000;
          blob = wrapPcm16AsWav(rawBytes, rate, 1);
        }
        return { url: URL.createObjectURL(blob), engine: `gemini-tts (${model})`, blob };
      } catch (_) {}
    }
    return null;
  }

  async function synthesizeSpeechAudio(text, options = {}) {
    const lang = options.lang || "es-MX";
    const useGeminiVoice = Boolean(options.useGeminiVoice && getApiKey());
    const geminiVoiceName = options.role === "hostB" ? "Puck" : (options.geminiVoice || "Aoede");

    // 1) Try Gemini Native Expressive TTS if requested & API key configured
    if (useGeminiVoice) {
      const gem = await synthesizeWithGeminiTts(text, geminiVoiceName);
      if (gem) return gem;
    }

    // 2) Try local KnowSpace Server MP3 TTS endpoint (/api/tts)
    const serverUrls = [];
    if (global.location?.protocol?.startsWith("http")) {
      serverUrls.push("/api/tts");
    }
    serverUrls.push("http://localhost:8765/api/tts");

    for (const endpoint of serverUrls) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, lang }),
        });
        if (res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 200) {
            return { url: URL.createObjectURL(blob), engine: "mp3-tts", blob };
          }
        }
      } catch (_) {}
    }

    return null;
  }

  // ========================================================================
  // 3. STRUCTURED KNOWLEDGE EXTRACTOR FROM ANY NOTE
  // ========================================================================
  function extractKnowledge(note) {
    const raw = String(note?.content || "").replace(/\r\n/g, "\n");
    const lines = raw.split("\n");
    const sections = [];
    const concepts = [];
    const facts = [];
    const qas = [];
    const seenTerms = new Set();

    let currentSection = { title: note?.title || "Introducción", points: [], rawLines: [] };

    function pushSection() {
      if (currentSection.points.length || currentSection.rawLines.length) {
        sections.push(currentSection);
      }
    }

    function addConcept(term, definition, sectionTitle) {
      const t = cleanInlineMd(term).replace(/[:—-]+$/, "").trim();
      const d = cleanInlineMd(definition).replace(/\.{2,}$/, ".").trim();
      if (!t || !d || t.length < 2 || d.length < 6) return;
      const key = normalizeText(t);
      if (/^(consejo de estudio|palabras clave detectadas|truco de memoria|nota|checklist)/.test(key)) return;
      if (seenTerms.has(key)) return;
      seenTerms.add(key);
      concepts.push({ term: t, definition: d, section: sectionTitle });
    }

    let inCode = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith("```")) { inCode = !inCode; continue; }
      if (inCode || !line || /^(-{3,}|\*{3,})$/.test(line)) continue;

      const hMatch = line.match(/^#{1,3}\s+(.+)$/);
      if (hMatch) {
        pushSection();
        currentSection = { title: cleanInlineMd(hMatch[1]), points: [], rawLines: [] };
        continue;
      }

      if (/^\|[\s:|-]+\|$/.test(line)) continue;

      if (line.startsWith("|") && line.endsWith("|")) {
        const cells = line.slice(1, -1).split("|").map((c) => cleanInlineMd(c));
        if (cells.length >= 2 && cells[0] && cells[1] && !/^(caracteristica|funcion|concepto|termino)$/i.test(normalizeText(cells[0]))) {
          const def = cells.length === 2 ? cells[1] : cells.slice(1).join(" · ");
          addConcept(cells[0], def, currentSection.title);
          currentSection.points.push(`${cells[0]}: ${def}`);
          facts.push({ text: `${cells[0]}: ${def}`, section: currentSection.title, highlight: cells[0] });
        }
        continue;
      }

      const strippedBullet = line.replace(/^[-*•>]\s+/, "").replace(/^\d+\.\s+/, "").replace(/^\[( |x|X)\]\s+/, "").trim();
      if (!strippedBullet) continue;

      const qaMatch = strippedBullet.match(/^(.+?)\s*::\s*(.+)$/);
      if (qaMatch) {
        const q = cleanInlineMd(qaMatch[1]);
        const a = cleanInlineMd(qaMatch[2]);
        qas.push({ question: q, answer: a });
        facts.push({ text: `${q} → ${a}`, section: currentSection.title, highlight: a });
        currentSection.points.push(`${q} ${a}`);
        continue;
      }

      const defMatch = strippedBullet.match(/^\*\*([^*]{2,90})\*\*\s*[:—-]\s*(.{6,})$/);
      if (defMatch) {
        addConcept(defMatch[1], defMatch[2], currentSection.title);
        const fullClean = cleanInlineMd(strippedBullet);
        currentSection.points.push(fullClean);
        facts.push({ text: fullClean, section: currentSection.title, highlight: cleanInlineMd(defMatch[1]) });
        continue;
      }

      const colonBullet = line.match(/^[-*•]\s+([^:]{3,50}):\s+(.{10,})$/);
      if (colonBullet) addConcept(colonBullet[1], colonBullet[2], currentSection.title);

      const hlMatch = strippedBullet.match(/==([^=]{3,90})==/);
      const cleanLine = cleanInlineMd(strippedBullet);
      if (cleanLine.length >= 12) {
        currentSection.rawLines.push(cleanLine);
        currentSection.points.push(cleanLine);
        facts.push({
          text: cleanLine,
          section: currentSection.title,
          highlight: hlMatch ? cleanInlineMd(hlMatch[1]) : null,
        });
      }
    }
    pushSection();

    if (concepts.length < 4) {
      sections.forEach((sec) => {
        if (sec.points.length && sec.title !== note?.title) addConcept(sec.title, sec.points[0], sec.title);
      });
    }
    if (concepts.length < 4) {
      facts.forEach((f) => {
        if (f.highlight && f.text.length > f.highlight.length + 10) {
          addConcept(f.highlight, f.text, f.section);
        } else if (concepts.length < 5) {
          const words = f.text.split(/\s+/).filter((w) => w.length > 4 && !STOPWORDS.has(normalizeText(w)));
          if (words[0]) addConcept(words[0].replace(/[.,;:!?()]/g, ""), f.text, f.section);
        }
      });
    }

    return {
      title: note?.title || "Apunte",
      summary: note?.summary || (facts[0]?.text || ""),
      sections: sections.length ? sections : [{ title: note?.title || "Resumen", points: facts.map((f) => f.text), rawLines: [] }],
      concepts,
      facts,
      qas,
    };
  }

  function extractKeywords(text) {
    const words = normalizeText(text).split(/\s+/);
    const freq = new Map();
    words.forEach((w) => {
      if (w.length >= 4 && !STOPWORDS.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
    });
    return Array.from(freq.keys()).slice(0, 12);
  }

  // ========================================================================
  // 4. IMAGE OCR + KEY POINTS + COMPLEMENTARY INFO ENRICHER (GEMINI FIRST!)
  // ========================================================================
  let tesseractPromise = null;
  function loadTesseractScript() {
    if (global.Tesseract) return Promise.resolve(global.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      script.async = true;
      script.onload = () => (global.Tesseract ? resolve(global.Tesseract) : reject(new Error("Tesseract no cargó")));
      script.onerror = () => {
        tesseractPromise = null;
        reject(new Error("No se pudo cargar el motor OCR"));
      };
      document.head.appendChild(script);
    });
    return tesseractPromise;
  }

  async function fetchWikipediaEnrichment(topicQuery) {
    if (!topicQuery || topicQuery.length < 3) return null;
    try {
      const searchUrl = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topicQuery)}&srlimit=1&format=json&origin=*`;
      const sRes = await fetch(searchUrl);
      if (!sRes.ok) return null;
      const sJson = await sRes.json();
      const first = sJson?.query?.search?.[0];
      if (!first?.title) return null;

      const sumUrl = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(first.title)}`;
      const sumRes = await fetch(sumUrl);
      if (!sumRes.ok) return null;
      const sumJson = await sumRes.json();
      if (!sumJson?.extract) return null;
      return {
        title: sumJson.title,
        extract: sumJson.extract.slice(0, 420) + (sumJson.extract.length > 420 ? "..." : ""),
      };
    } catch (_) {
      return null;
    }
  }

  function structureOcrTextLocally(rawText, fileName, wikiInfo) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 2);
    const joined = lines.join("\n");
    const sentences = joined.replace(/\n+/g, ". ").split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length >= 18);

    const scored = sentences.map((s) => {
      let score = 0;
      if (/:|—|-/.test(s)) score += 3;
      if (/\d{2,4}|=|%/.test(s)) score += 2;
      if (/\b(es|son|significa|consiste|causa|consecuencia|ley|formula|funcion|proceso|etapa|tipo)\b/i.test(s)) score += 2;
      if (s.length >= 35 && s.length <= 200) score += 2;
      return { s, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const topPoints = scored.slice(0, 5).map((x) => x.s);

    const wordCounts = new Map();
    normalizeText(joined).split(/\s+/).forEach((w) => {
      if (w.length >= 5 && !STOPWORDS.has(w)) wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
    });
    const topTerms = Array.from(wordCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5).map((e) => e[0]);

    const cleanName = fileName.replace(/\.[^.]+$/, "");
    const parts = [`## 📸 Análisis de imagen: ${cleanName}`];

    if (topPoints.length) {
      parts.push(`\n### ⭐ Lo más importante`);
      topPoints.forEach((pt) => {
        const colonIdx = pt.indexOf(":");
        if (colonIdx > 2 && colonIdx < 45) parts.push(`- **${pt.slice(0, colonIdx).trim()}**: ==${pt.slice(colonIdx + 1).trim()}==`);
        else parts.push(`- ==${pt}==`);
      });
    }

    parts.push(`\n### 📝 Transcripción limpia`);
    if (lines.length) lines.forEach((l) => parts.push(l));
    else parts.push("*(No se detectó texto nítido en la imagen. Conecta Gemini IA para leer letra a mano o fotos complejas.)*");

    parts.push(`\n### 💡 Información clave complementaria`);
    if (wikiInfo) parts.push(`> 🧠 **Contexto ampliado (${wikiInfo.title}):** ${wikiInfo.extract}`);
    if (topTerms.length) {
      parts.push(`- **Palabras clave detectadas**: ${topTerms.map((t) => `\`${t}\``).join(", ")}.`);
    }
    if (topPoints[0]) parts.push(`- ¿Cuál es la idea principal extraída de "${cleanName}"? :: ${topPoints[0]}`);

    return {
      markdown: parts.join("\n"),
      suggestedTitle: wikiInfo?.title || (lines[0] && lines[0].length < 65 ? lines[0] : cleanName),
      detectedTerms: topTerms,
      engine: "local-ocr",
    };
  }

  function prepareImageForVision(dataUrl, maxDim = 1800) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) { resolve(dataUrl); return; }
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const tw = Math.round(w * scale);
          const th = Math.round(h * scale);
          const canvas = document.createElement("canvas");
          canvas.width = tw;
          canvas.height = th;
          const c = canvas.getContext("2d");
          c.fillStyle = "#ffffff";
          c.fillRect(0, 0, tw, th);
          c.drawImage(img, 0, 0, tw, th);
          resolve(canvas.toDataURL("image/jpeg", 0.92));
        } catch (_) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function preprocessForLocalOcr(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          const scale = Math.max(1, Math.min(2, 1600 / Math.max(w, h)));
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          const c = canvas.getContext("2d");
          c.fillStyle = "#ffffff";
          c.fillRect(0, 0, canvas.width, canvas.height);
          c.filter = "grayscale(100%) contrast(155%)";
          c.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/png"));
        } catch (_) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function analyzeImageAttachment(dataUrl, fileName, onProgress = () => {}, options = {}) {
    const forceLocal = Boolean(options.forceLocal);

    // ALWAYS use Gemini Vision when API key is configured (and never silently fall back to awful Tesseract!)
    if (!forceLocal) {
      if (!getApiKey()) {
        const err = new Error("NEED_GEMINI_KEY");
        err.code = "NEED_GEMINI_KEY";
        throw err;
      }

      onProgress(15, "Optimizando imagen para lectura de alta precisión...");
      const optimizedUrl = await prepareImageForVision(dataUrl, 1800);

      onProgress(35, `Transcribiendo imagen con Gemini Vision (${getPreferredModel() === "auto" ? "Mejor modelo" : getPreferredModel()})...`);
      const prompt = `Eres un experto en transcripción académica y estudio visual. Lee con MÁXIMA precisión TODO el texto visible en esta imagen ("${fileName}"), ya sea impreso, pizarra, diapositiva, esquema, tabla, fórmulas matemáticas o escritura a mano.

REGLAS ESTRICTAS:
1. NO inventes ni omitas texto que aparezca en la imagen: transcribe fielmente encabezados, subtítulos, viñetas, fechas, definiciones y fórmulas.
2. Si hay errores leves de ortografía en un cuaderno o pizarra, corrígelos con naturalidad sin cambiar el significado.
3. Responde en Markdown limpio en español con EXACTAMENTE estas 4 secciones:

## 📸 Análisis de imagen: [título claro y preciso del tema]

### ⭐ Lo más importante
(Resume los conceptos, definiciones, fechas o fórmulas esenciales usando formato "- **Concepto**: ==explicación clave==")

### 📝 Transcripción completa y fiel
(Todo el contenido escrito en la imagen, bien organizado con subtítulos, listas o tablas si corresponde)

### 💡 Información clave adicional para dominar el tema
(Añade contexto académico importante que complemente lo de la imagen: explicaciones de fondo, trucos de memoria, ejemplos o detalles que suelen preguntar en exámenes, y al menos 3 líneas de repaso con formato "- ¿Pregunta? :: Respuesta")`;

      const md = await callGeminiSimple(prompt, optimizedUrl, false, 0.12);
      if (!md || !md.trim()) {
        throw new Error("Gemini Vision devolvió una respuesta vacía. Intenta de nuevo.");
      }

      onProgress(100, `¡Transcripción completada con ${discoveredBestModel || "Gemini"}!`);
      const titleMatch = md.match(/^##\s+📸\s*Análisis de imagen:\s*(.+)$/m);
      return {
        markdown: md.trim(),
        suggestedTitle: titleMatch ? titleMatch[1].trim() : fileName.replace(/\.[^.]+$/, ""),
        detectedTerms: [],
        engine: `gemini-vision (${discoveredBestModel || "Gemini"})`,
      };
    }

    // Explicit Local Fallback OCR (only when user explicitly chooses local OCR without Gemini)
    onProgress(10, "Mejorando contraste de imagen y cargando OCR local...");
    const cleanedImg = await preprocessForLocalOcr(dataUrl);
    const Tesseract = await loadTesseractScript();
    onProgress(22, "Leyendo texto con OCR local básico...");

    const result = await Tesseract.recognize(cleanedImg, "spa+eng", {
      logger: (m) => {
        if (m.status === "recognizing text" && typeof m.progress === "number") {
          onProgress(25 + Math.round(m.progress * 55), `Transcribiendo con OCR local (${Math.round(m.progress * 100)}%)...`);
        }
      },
    });

    const rawText = result?.data?.text || "";
    onProgress(86, "Extrayendo puntos clave e información adicional...");
    const firstUsefulLine = rawText.split("\n").map((s) => s.trim()).find((s) => s.length >= 4 && s.length <= 60);
    const wikiInfo = await fetchWikipediaEnrichment(firstUsefulLine || fileName.replace(/\.[^.]+$/, ""));
    onProgress(100, "¡Análisis local completado!");
    return structureOcrTextLocally(rawText, fileName, wikiInfo);
  }

  // ========================================================================
  // 5. CUSTOMIZABLE MULTI-TYPE QUIZ GENERATOR (GEMINI FIRST + LOCAL FALLBACK)
  // ========================================================================
  function buildLocalQuestion(type, kb, usedIndices, difficulty) {
    const { concepts, facts, qas } = kb;

    function pickConcept() {
      for (let i = 0; i < concepts.length; i++) {
        if (!usedIndices.concepts.has(i)) {
          usedIndices.concepts.add(i);
          return { item: concepts[i], idx: i };
        }
      }
      if (!concepts.length) return null;
      const idx = Math.floor(Math.random() * concepts.length);
      return { item: concepts[idx], idx };
    }

    function pickFact() {
      for (let i = 0; i < facts.length; i++) {
        if (!usedIndices.facts.has(i)) {
          usedIndices.facts.add(i);
          return facts[i];
        }
      }
      return facts.length ? facts[Math.floor(Math.random() * facts.length)] : null;
    }

    const fallbackDistractors = [
      "Un proceso exclusivo de reacciones inorgánicas externas",
      "Una regla que solo aplica en ausencia total de factores previos",
      "Un elemento secundario sin relación con el tema principal",
      "Una propiedad inversa que anula el concepto central",
    ];

    if (type === "single") {
      if (qas.length && usedIndices.qas.size < qas.length) {
        const qIdx = usedIndices.qas.size;
        usedIndices.qas.add(qIdx);
        const qa = qas[qIdx];
        const pool = shuffleArray([...concepts.map((c) => c.definition).filter((d) => d !== qa.answer), ...fallbackDistractors]).slice(0, 3);
        const options = shuffleArray([qa.answer, ...pool]);
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "single",
          question: qa.question,
          options,
          correctIndex: options.indexOf(qa.answer),
          explanation: `Según tus apuntes: ${qa.answer}`,
        };
      }
      const picked = pickConcept();
      if (!picked) return null;
      const { item } = picked;
      if (difficulty === "hard" && concepts.length >= 3) {
        const distractors = shuffleArray(concepts.filter((c) => c.term !== item.term).map((c) => c.term)).slice(0, 3);
        while (distractors.length < 3) distractors.push(`Concepto alternativo ${distractors.length + 1}`);
        const options = shuffleArray([item.term, ...distractors]);
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "single",
          question: `¿A qué concepto corresponde la siguiente descripción?\n"${item.definition}"`,
          options,
          correctIndex: options.indexOf(item.term),
          explanation: `"${item.term}" se define como: ${item.definition}`,
        };
      }
      const distractors = shuffleArray([...concepts.filter((c) => c.term !== item.term).map((c) => c.definition), ...fallbackDistractors]).slice(0, 3);
      const options = shuffleArray([item.definition, ...distractors]);
      return {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "single",
        question: `¿Qué caracteriza o define mejor a "${item.term}"?`,
        options,
        correctIndex: options.indexOf(item.definition),
        explanation: `${item.term}: ${item.definition}`,
      };
    }

    if (type === "multi") {
      if (concepts.length >= 2) {
        const pickedList = shuffleArray(concepts).slice(0, Math.min(3, concepts.length));
        const correctCount = Math.min(2, pickedList.length);
        const trueItems = pickedList.slice(0, correctCount).map((c) => ({ text: `${c.term}: ${c.definition}`, isTrue: true }));
        const falseItems = [{ text: `${concepts[0].term}: ${concepts[concepts.length - 1].definition}`, isTrue: false }];
        falseItems.push({ text: `Ninguno de los conceptos de "${kb.title}" influye en el tema estudiado.`, isTrue: false });
        const combined = shuffleArray([...trueItems, ...falseItems]).slice(0, 4);
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "multi",
          question: `Selecciona TODAS las afirmaciones correctas sobre "${kb.title}":`,
          options: combined.map((it) => it.text),
          correctIndices: combined.map((it, idx) => (it.isTrue ? idx : -1)).filter((i) => i !== -1),
          explanation: "Las afirmaciones verdaderas coinciden con las definiciones de tus apuntes.",
        };
      }
      return buildLocalQuestion("single", kb, usedIndices, difficulty);
    }

    if (type === "tf") {
      const picked = pickConcept();
      if (!picked) {
        const fact = pickFact();
        if (!fact) return null;
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "tf",
          question: `Verdadero o Falso: ${fact.text}`,
          correctBool: true,
          explanation: `Es verdadero según tu sección "${fact.section}".`,
        };
      }
      const makeFalse = concepts.length >= 2 && Math.random() > 0.5;
      if (makeFalse) {
        const other = concepts.find((c) => c.term !== picked.item.term);
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "tf",
          question: `Verdadero o Falso: "${picked.item.term}" se refiere a: ${other.definition}`,
          correctBool: false,
          explanation: `Falso. Esa descripción pertenece a "${other.term}".`,
        };
      }
      return {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "tf",
        question: `Verdadero o Falso: "${picked.item.term}" — ${picked.item.definition}`,
        correctBool: true,
        explanation: "¡Verdadero! Exactamente como aparece en tus apuntes.",
      };
    }

    if (type === "match") {
      if (concepts.length >= 2) {
        const chosen = shuffleArray(concepts).slice(0, Math.min(4, concepts.length));
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "match",
          question: `Une con líneas cada concepto de "${kb.title}" con su definición correcta:`,
          pairs: chosen.map((c) => ({
            left: c.term,
            right: c.definition.length > 105 ? c.definition.slice(0, 102) + "..." : c.definition,
          })),
          explanation: "Cada término de la izquierda corresponde a su definición exacta.",
        };
      }
      return buildLocalQuestion("single", kb, usedIndices, difficulty);
    }

    if (type === "fill") {
      const picked = pickConcept();
      if (picked) {
        const bank = shuffleArray([picked.item.term, ...concepts.filter((c) => c.term !== picked.item.term).map((c) => c.term)]).slice(0, 4);
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "fill",
          question: `Completa el espacio en blanco:\n"________ : ${picked.item.definition}"`,
          answer: picked.item.term,
          wordBank: bank.length >= 2 ? bank : [],
          explanation: `La respuesta correcta es "${picked.item.term}".`,
        };
      }
      return buildLocalQuestion("single", kb, usedIndices, difficulty);
    }

    if (type === "open") {
      const picked = pickConcept();
      if (picked) {
        return {
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: "open",
          question: `Explica y argumenta con tus propias palabras: ¿qué es "${picked.item.term}" y por qué es importante en "${kb.title}"?`,
          modelAnswer: `${picked.item.term}: ${picked.item.definition}`,
          keywords: extractKeywords(`${picked.item.term} ${picked.item.definition}`),
          explanation: `Respuesta de referencia: ${picked.item.definition}`,
        };
      }
      const sec = kb.sections[Math.floor(Math.random() * kb.sections.length)];
      const ref = sec.points.slice(0, 2).join(" ");
      return {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: "open",
        question: `Resume y argumenta los puntos clave sobre "${sec.title}":`,
        modelAnswer: ref || kb.summary,
        keywords: extractKeywords(ref || kb.summary),
        explanation: `Puntos clave de referencia: ${ref || kb.summary}`,
      };
    }

    return null;
  }

  async function generateQuizFromNote(note, config = {}) {
    const count = Math.max(2, Math.min(20, Number(config.count) || 5));
    const types = Array.isArray(config.types) && config.types.length ? config.types : ["single", "match", "fill", "open"];
    const difficulty = config.difficulty || "medium";

    if (getApiKey()) {
      try {
        const prompt = `Genera un quiz educativo en JSON en español sobre "${note.title}".
Exactamente ${count} preguntas (dificultad: ${difficulty}), tipos: ${types.join(", ")}.
Devuelve SOLO un array JSON:
- single: {"type":"single","question":"...","options":["a","b","c","d"],"correctIndex":0,"explanation":"..."}
- multi: {"type":"multi","question":"...","options":["a","b","c","d"],"correctIndices":[0,2],"explanation":"..."}
- tf: {"type":"tf","question":"...","correctBool":true,"explanation":"..."}
- match: {"type":"match","question":"Une cada concepto:","pairs":[{"left":"...","right":"..."}],"explanation":"..."} (3 pares)
- fill: {"type":"fill","question":"Completa: ... ________ ...","answer":"...","wordBank":["...","...","..."],"explanation":"..."}
- open: {"type":"open","question":"Argumenta ...","modelAnswer":"...","keywords":["...","..."],"explanation":"..."}

Contenido:
${String(note.content || note.title).slice(0, 3500)}`;

        const aiRes = await callGemini({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          expectJson: true,
          temperature: 0.4,
          preferFast: true,
          disableThinking: true,
          maxOutputTokens: 1600,
          timeoutMs: 9000,
        });
        const aiQuestions = aiRes?.data;
        if (Array.isArray(aiQuestions) && aiQuestions.length) {
          return aiQuestions.slice(0, count).map((q, idx) => ({ ...q, id: `aiq-${Date.now()}-${idx}` }));
        }
      } catch (err) {
        console.warn("Gemini Quiz tardó o falló, usando generador local instantáneo:", err);
      }
    }

    const kb = extractKnowledge(note);
    const usedIndices = { concepts: new Set(), facts: new Set(), qas: new Set() };
    const questions = [];
    for (let i = 0; i < count; i++) {
      const q = buildLocalQuestion(types[i % types.length], kb, usedIndices, difficulty);
      if (q) questions.push(q);
    }
    return questions;
  }

  async function gradeOpenAnswer(userAnswer, question) {
    const cleanUser = normalizeText(userAnswer);
    if (cleanUser.length < 6) {
      return {
        score: 0,
        passed: false,
        feedback: "Tu respuesta es demasiado corta. Intenta explicar la idea principal con más detalle.",
        matchedKeywords: [],
        missingKeywords: question.keywords || [],
      };
    }

    // Compute instant local semantic score first (<5ms)
    const keywords = question.keywords?.length ? question.keywords : extractKeywords(question.modelAnswer);
    const matched = [];
    const missing = [];
    keywords.forEach((kw) => {
      const stem = kw.slice(0, Math.max(4, kw.length - 2));
      if (cleanUser.includes(stem)) matched.push(kw);
      else missing.push(kw);
    });
    const ratio = keywords.length ? matched.length / keywords.length : 0.6;
    const lengthBonus = cleanUser.split(/\s+/).length >= 10 ? 0.15 : 0;
    const localScore = Math.min(100, Math.round((ratio * 0.85 + lengthBonus) * 100));
    const localPassed = localScore >= 45;
    const localFeedback = localScore >= 80
      ? "¡Excelente argumentación! Cubriste los conceptos esenciales con claridad."
      : localPassed
      ? "Buen argumento. Captaste la idea general; revisa la respuesta modelo para pulir detalles."
      : "Te faltaron algunos conceptos clave. Compara tu respuesta con la referencia para reforzar el punto.";

    // If Gemini Key is active, try ultra-fast Flash grading with STRICT 2.8s timeout so it NEVER blocks!
    if (getApiKey()) {
      try {
        const prompt = `Evalúa brevemente en JSON (máx 18 palabras en feedback):
Pregunta: ${question.question}
Referencia: ${question.modelAnswer}
Estudiante: ${userAnswer}
JSON exacto: {"score":0-100,"passed":true/false,"feedback":"..."}`;
        const res = await callGemini({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          expectJson: true,
          temperature: 0.2,
          preferFast: true,
          disableThinking: true,
          maxOutputTokens: 140,
          timeoutMs: 2800,
        });
        if (typeof res?.data?.score === "number") {
          return {
            score: Math.max(0, Math.min(100, Math.round(res.data.score))),
            passed: Boolean(res.data.passed),
            feedback: res.data.feedback || localFeedback,
            matchedKeywords: matched,
            missingKeywords: missing.slice(0, 4),
          };
        }
      } catch (_) {
        // Timeout or error -> return instant local grade seamlessly without blocking!
      }
    }

    return { score: localScore, passed: localPassed, feedback: localFeedback, matchedKeywords: matched, missingKeywords: missing.slice(0, 4) };
  }

  // ========================================================================
  // 6. TUTOR GEMINI CHAT ENGINE (EXPLAIN TOPICS + GENERATE QUIZZES IN CHAT)
  // ========================================================================
  function parseQuizIntentFromPrompt(userText) {
    const norm = normalizeText(userText);
    const wantsQuiz = /\b(quiz|quizes|quizzes|cuestionario|examen|test|preguntas|ponme a prueba|evaluame)\b/.test(norm);
    if (!wantsQuiz) return null;

    const numMatch = norm.match(/\b(\d{1,2})\s*(preguntas|items|reactivos)?\b/);
    const count = numMatch ? Math.max(2, Math.min(15, Number(numMatch[1]))) : 5;

    const types = [];
    if (/unic|seleccion/.test(norm)) types.push("single");
    if (/multipl/.test(norm)) types.push("multi");
    if (/unir|linea|relacion/.test(norm)) types.push("match");
    if (/complet/.test(norm)) types.push("fill");
    if (/verdadero|falso/.test(norm)) types.push("tf");
    if (/argument|abiert|explica/.test(norm)) types.push("open");
    if (!types.length) types.push("single", "match", "fill", "tf", "open");

    return { count, types };
  }

  async function sendTutorChat({ history = [], userText, note = null, imageDataUrl = null, forceQuiz = false, onStream = null }) {
    const quizIntent = forceQuiz ? { count: 5, types: ["single", "multi", "match", "fill", "open"] } : parseQuizIntentFromPrompt(userText);

    // A) Quiz creation directly from Chat!
    if (quizIntent) {
      const targetNote = note || {
        id: null,
        title: userText.replace(/^(crea|haz|genera|hazme|dame)\s+(un|una)?\s*(quiz|cuestionario|examen|test)\s*(de|sobre)?\s*/i, "").trim() || "Tema del chat",
        subjectId: "",
        content: `Tema solicitado por el estudiante: ${userText}`,
      };

      if (getApiKey() || note) {
        const questions = await generateQuizFromNote(targetNote, {
          count: quizIntent.count,
          types: quizIntent.types,
          difficulty: "medium",
        });
        if (questions.length) {
          return {
            reply: `¡Listo! He creado un **quiz interactivo de ${questions.length} preguntas** sobre **${targetNote.title}** (${
              getApiKey() ? `generado con ${discoveredBestModel || "Gemini"}` : "generado desde tu apunte"
            }). Pulsa el botón de abajo para resolverlo ahora mismo.`,
            model: getApiKey() ? discoveredBestModel || "Gemini" : "Asistente Local",
            generatedQuiz: {
              title: `Quiz: ${targetNote.title}`,
              subjectId: note?.subjectId || "",
              noteId: note?.id || null,
              questions,
            },
          };
        }
      }
    }

    // B) Ultra-Fast Streaming Gemini Conversational Tutor
    if (getApiKey()) {
      const systemPrompt = `Eres Tutor Gemini en KnowSpace, un profesor personal claro, directo, ameno y rápido que responde en español.
Usa listas limpias, ejemplos breves y ==resaltados== para los conceptos clave. Responde de forma concisa y útil sin rodeos innecesarios.
${
  note
    ? `\nAPUNTE DE CONTEXTO:\nTítulo: "${note.title}"\nContenido:\n${note.content.slice(0, 4500)}`
    : "\nEl estudiante puede preguntarte sobre cualquier materia o tema libre."
}`;

      const contents = history.slice(-8).map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }],
      }));

      const userParts = [{ text: userText || "Explícame esta imagen en detalle." }];
      if (imageDataUrl && imageDataUrl.startsWith("data:")) {
        const optImg = await prepareImageForVision(imageDataUrl, 1600);
        const m = optImg.match(/^data:([^;]+);base64,(.+)$/);
        if (m) userParts.push({ inlineData: { mimeType: m[1], data: m[2] } });
      }
      contents.push({ role: "user", parts: userParts });

      const result = onStream
        ? await streamGemini({ contents, systemInstruction: systemPrompt, temperature: 0.65, maxOutputTokens: 900, onChunk: onStream })
        : await callGemini({ contents, systemInstruction: systemPrompt, temperature: 0.65, preferFast: true, disableThinking: true, maxOutputTokens: 900 });
      return {
        reply: result.text,
        model: result.model,
        generatedQuiz: null,
      };
    }

    // C) Helpful Local Assistant Fallback (when no Gemini API Key is set yet)
    if (note) {
      const kb = extractKnowledge(note);
      const qNorm = normalizeText(userText);
      const matchingConcepts = kb.concepts.filter(
        (c) => qNorm.includes(normalizeText(c.term)) || normalizeText(c.definition).split(" ").some((w) => w.length > 4 && qNorm.includes(w))
      );

      if (matchingConcepts.length) {
        const lines = matchingConcepts.slice(0, 4).map((c) => `- **${c.term}**: ==${c.definition}==`).join("\n");
        return {
          reply: `Según tu apunte **"${note.title}"**, esto es lo más relevante sobre tu duda:\n\n${lines}\n\n> 💡 *Conecta tu API Key gratuita de Gemini en el botón **✨ Conectar Gemini** arriba para que pueda responder dudas abiertas de cualquier tema y profundizar con ejemplos personalizados.*`,
          model: "Asistente Local",
          generatedQuiz: null,
        };
      }

      const summaryList = kb.concepts.slice(0, 5).map((c) => `- **${c.term}**: ${c.definition}`).join("\n");
      return {
        reply: `Aquí tienes una explicación rápida basada en tu apunte **"${note.title}"**:\n\n${summaryList || kb.summary}\n\nPuedes escribirme **"hazme un quiz de 5 preguntas"** para practicar este apunte ahora mismo, o conectar tu **API Key de Gemini** arriba para charlar libremente sobre cualquier materia.`,
        model: "Asistente Local",
        generatedQuiz: null,
      };
    }

    // Open topic without Gemini key -> try Wikipedia brief explanation + invite to connect Gemini
    const wiki = await fetchWikipediaEnrichment(userText.replace(/^(explica|explicame|que es|hablame de|dime sobre)\s+/i, "").trim());
    if (wiki) {
      return {
        reply: `## 📖 ${wiki.title}\n\n${wiki.extract}\n\n> ✨ *Estoy en modo local. Si conectas tu API Key gratuita de **Gemini** (botón arriba), puedo darte explicaciones interactivas completas, resolver ejercicios paso a paso y crear quizzes de cualquier tema libre.*`,
        model: "Asistente Local + Wikipedia",
        generatedQuiz: null,
      };
    }

    return {
      reply: `Para conversar libremente sobre cualquier tema, explicarte conceptos a fondo y crear quizzes de temas que aún no están en tus apuntes, conecta tu **API Key gratuita de Gemini** haciendo clic en **🔑 Conectar Gemini** arriba.\n\nMientras tanto, también puedes seleccionar uno de tus apuntes en el menú de arriba y pedirme **"hazme un quiz"** o **"explícame este apunte"**.`,
      model: "Asistente Local",
      generatedQuiz: null,
    };
  }

  // ========================================================================
  // 7. DUOLINGO-STYLE LEARNING PATH GENERATOR
  // ========================================================================
  function generateLearningPath(note, stepCount = 5) {
    const kb = extractKnowledge(note);
    const allConcepts = kb.concepts.length
      ? kb.concepts
      : kb.facts.map((f, i) => ({ term: `Punto clave ${i + 1}`, definition: f.text, section: f.section }));

    const half = Math.max(1, Math.ceil(allConcepts.length / 2));
    const firstConcepts = allConcepts.slice(0, half);
    const secondConcepts = allConcepts.slice(half);

    function makeMiniQuestions(conceptSubset, count, types) {
      const miniKb = { ...kb, concepts: conceptSubset.length ? conceptSubset : allConcepts };
      const used = { concepts: new Set(), facts: new Set(), qas: new Set() };
      const qs = [];
      for (let i = 0; i < count; i++) {
        const q = buildLocalQuestion(types[i % types.length], miniKb, used, "medium");
        if (q) qs.push(q);
      }
      return qs;
    }

    const steps = [
      {
        id: "step-1", kind: "explain", icon: "📖", title: "Explicación de conceptos",
        subtitle: `Domina las bases de ${kb.title}`, xpReward: 40, completed: false, stars: 0,
        cards: kb.sections.slice(0, 4).map((s) => ({ heading: s.title, body: s.points.slice(0, 4) })),
        checkQuestions: makeMiniQuestions(firstConcepts, Math.min(2, Math.max(1, firstConcepts.length)), ["tf", "single"]),
      },
      {
        id: "step-2", kind: "practice", icon: "🔗", title: "Conecta las ideas",
        subtitle: "Une conceptos y completa frases clave", xpReward: 50, completed: false, stars: 0,
        questions: makeMiniQuestions(allConcepts, 4, ["match", "fill", "single", "tf"]),
      },
      {
        id: "step-3", kind: "practice", icon: "⚡", title: "Práctica dinámica",
        subtitle: "Preguntas variadas de selección y comprensión", xpReward: 60, completed: false, stars: 0,
        questions: makeMiniQuestions(secondConcepts.length ? secondConcepts : allConcepts, 4, ["single", "multi", "fill", "tf"]),
      },
      {
        id: "step-4", kind: "deepen", icon: "🧠", title: "Profundiza y argumenta",
        subtitle: "Demuestra que entiendes el porqué de cada punto", xpReward: 70, completed: false, stars: 0,
        questions: makeMiniQuestions(allConcepts, 3, ["open", "match", "multi"]),
      },
      {
        id: "step-5", kind: "boss", icon: "🏆", title: "Prueba Final de Dominio",
        subtitle: "Comprueba que dominas todos los puntos del apunte", xpReward: 120, completed: false, stars: 0,
        questions: makeMiniQuestions(allConcepts, Math.min(8, Math.max(5, allConcepts.length)), ["single", "match", "fill", "tf", "multi", "open"]),
      },
    ];

    let finalSteps = steps;
    if (stepCount === 3) finalSteps = [steps[0], steps[2], steps[4]];
    else if (stepCount === 4) finalSteps = [steps[0], steps[1], steps[3], steps[4]];

    return {
      id: `path-${note.id}`,
      noteId: note.id,
      title: note.title,
      subjectId: note.subjectId,
      createdAt: Date.now(),
      xpEarned: 0,
      steps: finalSteps,
    };
  }

  // ========================================================================
  // 8. AUDIO-CHISME / DYNAMIC STORYTELLING SCRIPT GENERATOR
  // ========================================================================
  function buildLocalAudioScript(note, style = "chisme") {
    const kb = extractKnowledge(note);
    const segments = [];

    if (style === "chisme") {
      segments.push({
        speaker: "Narradora", role: "hostA", sectionTitle: "Introducción",
        text: `¡Oye, ven rápido y siéntate porque te tengo el chisme completo sobre ${kb.title}! Te prometo que después de escuchar esto no se te va a olvidar jamás en el examen.`,
      });
      if (kb.summary) {
        segments.push({
          speaker: "Narradora", role: "hostA", sectionTitle: "De qué va el asunto",
          text: `Para ponerte en contexto rapidísimo: ${kb.summary.replace(/\.+$/, "")}. Pero espérate, que lo bueno apenas empieza.`,
        });
      }
      const connectors = ["¡Agárrate con esta parte!", "Y aquí es donde la cosa se pone buenísima:", "Ahora, no te vas a creer este detalle clave:", "Pero espera, porque el drama sigue con", "Y para rematar el chisme, hablemos de"];
      kb.sections.forEach((sec, idx) => {
        const bullets = sec.points.slice(0, 5);
        if (!bullets.length) return;
        const body = bullets.map((pt, pIdx) => {
          const cleanPt = pt.replace(/\.+$/, "");
          if (pIdx === 0) return `Resulta que ${cleanPt.charAt(0).toLowerCase() + cleanPt.slice(1)}.`;
          if (pIdx === bullets.length - 1) return `Y ojo al dato final: ${cleanPt}.`;
          return `Además, fíjate en esto: ${cleanPt}.`;
        }).join(" ");
        segments.push({ speaker: "Narradora", role: "hostA", sectionTitle: sec.title, text: `${connectors[idx % connectors.length]} ${sec.title}. ${body}` });
      });
      if (kb.concepts.length) {
        const top3 = kb.concepts.slice(0, 3).map((c) => c.term).join(", ");
        segments.push({
          speaker: "Narradora", role: "hostA", sectionTitle: "Cierre y truco de examen",
          text: `¡Y listo, ya tienes todo el chisme completito! Si te preguntan por ${top3}, ya sabes exactamente qué responder. Repásalo una vez más y vas directo por la nota máxima.`,
        });
      }
    } else if (style === "historia") {
      segments.push({
        speaker: "Narrador", role: "hostA", sectionTitle: "Prólogo",
        text: `Imagina que entramos en una película llamada "${kb.title}". Cada concepto que estás por escuchar es un protagonista con una misión vital en esta historia.`,
      });
      kb.sections.forEach((sec, idx) => {
        const bullets = sec.points.slice(0, 5).map((p) => p.replace(/\.+$/, ""));
        if (!bullets.length) return;
        segments.push({ speaker: "Narrador", role: "hostA", sectionTitle: `Capítulo ${idx + 1}: ${sec.title}`, text: `Capítulo ${idx + 1}: ${sec.title}. En esta escena descubrimos que ${bullets.join(". Mientras tanto, ")}.` });
      });
      segments.push({ speaker: "Narrador", role: "hostA", sectionTitle: "Epílogo", text: `Y así concluye nuestro viaje por ${kb.title}. Ahora cada pieza encaja como un guion perfecto en tu memoria.` });
    } else if (style === "podcast") {
      segments.push({ speaker: "Sofía", role: "hostA", sectionTitle: "Intro del Podcast", text: `¡Bienvenidos a un nuevo episodio de KnowSpace Podcast! Hoy vamos a desmenuzar ${kb.title} de forma súper fácil y entretenida.` });
      segments.push({ speaker: "Mateo", role: "hostB", sectionTitle: "Intro del Podcast", text: `¡Totalmente! A veces este tema suena intimidante, pero cuando lo explicamos bien tiene todo el sentido del mundo. ¿Por dónde arrancamos?` });
      kb.sections.forEach((sec, idx) => {
        const bullets = sec.points.slice(0, 4).map((p) => p.replace(/\.+$/, ""));
        if (!bullets.length) return;
        segments.push({ speaker: "Sofía", role: "hostA", sectionTitle: sec.title, text: `Vamos con el punto ${idx + 1}: ${sec.title}. ¿Qué es lo que sí o sí tenemos que recordar aquí?` });
        segments.push({ speaker: "Mateo", role: "hostB", sectionTitle: sec.title, text: `Mira, es clave entender esto: ${bullets.join(". Y además, ")}.` });
      });
      segments.push({ speaker: "Sofía", role: "hostA", sectionTitle: "Cierre", text: `¡Buenísimo resumen, Mateo! Con estos puntos claros ya dominas ${kb.title}. ¡Nos escuchamos en el próximo repaso!` });
    } else {
      segments.push({ speaker: "Tutor", role: "hostA", sectionTitle: "Resumen Express", text: `Resumen express de ${kb.title}. Presta atención a los puntos esenciales que pueden salir en tu prueba.` });
      kb.sections.forEach((sec) => {
        const bullets = sec.points.slice(0, 4).map((p) => p.replace(/\.+$/, ""));
        if (!bullets.length) return;
        segments.push({ speaker: "Tutor", role: "hostA", sectionTitle: sec.title, text: `${sec.title}: ${bullets.join(". ")}.` });
      });
      segments.push({ speaker: "Tutor", role: "hostA", sectionTitle: "Final", text: `Fin del repaso rápido de ${kb.title}. ¡Mucho éxito estudiando!` });
    }
    return segments;
  }

  async function generateAudioScript(note, style = "chisme") {
    if (getApiKey()) {
      try {
        const styleDescriptions = {
          chisme: 'como un chisme súper entretenido, dinámico, cercano y divertido ("¡Oye, no te vas a creer...!") que cubra TODOS los puntos importantes del apunte',
          historia: "como una historia o película atrapante donde los conceptos son personajes y eventos conectados que cubren todo el apunte",
          podcast: 'como un podcast dinámico entre dos amigos ("Sofía" con role="hostA" y "Mateo" con role="hostB") explicando todos los puntos del apunte con humor y claridad',
          express: "como un audio resumen express claro, enérgico y directo al grano para repasar antes de un examen",
        };
        const prompt = `Convierte este apunte en un guion de audio en español, narrado ${styleDescriptions[style] || styleDescriptions.chisme}.
Abarca TODOS los conceptos importantes de forma amena. Sin símbolos de Markdown porque se leerá en voz alta.
Devuelve ÚNICAMENTE un array JSON de 5 a 9 segmentos:
[{ "speaker": "Narradora", "role": "hostA", "sectionTitle": "Título", "text": "Texto natural..." }]

Título: ${note.title}
Contenido:
${note.content}`;
        const aiSegs = await callGeminiSimple(prompt, null, true);
        if (Array.isArray(aiSegs) && aiSegs.length) {
          return aiSegs.map((s) => ({
            speaker: s.speaker || "Narrador",
            role: s.role === "hostB" ? "hostB" : "hostA",
            sectionTitle: s.sectionTitle || "Bloque",
            text: cleanInlineMd(s.text || ""),
          }));
        }
      } catch (err) {
        console.warn("Gemini Audio Script falló, usando generador local:", err);
      }
    }
    return buildLocalAudioScript(note, style);
  }

  // ========================================================================
  // 9. NOTEBOOKLM-STYLE SOURCE IMPORTERS (Web Research, URL/YouTube, Books, Paste)
  // ========================================================================
  async function researchWebTopic({ query, scope = "web", mode = "fast" }) {
    const cleanQ = String(query || "").trim();
    if (!cleanQ) throw new Error("Escribe un tema para investigar.");

    // Always gather real Spanish Wikipedia context in parallel (fast 4s cap)!
    let wikiResults = [];
    try {
      const sRes = await fetchWithTimeout(
        `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&srlimit=${mode === "deep" ? 3 : 2}&format=json&origin=*`,
        {},
        4000
      );
      if (sRes.ok) {
        const sJson = await sRes.json();
        const hits = sJson?.query?.search || [];
        const summaries = await Promise.all(
          hits.map(async (h) => {
            try {
              const sumRes = await fetchWithTimeout(
                `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title)}`,
                {},
                3500
              );
              if (!sumRes.ok) return null;
              const sj = await sumRes.json();
              return sj?.extract
                ? { title: sj.title, extract: sj.extract, url: sj?.content_urls?.desktop?.page || "" }
                : null;
            } catch (_) {
              return null;
            }
          })
        );
        wikiResults = summaries.filter(Boolean);
      }
    } catch (_) {}

    if (getApiKey()) {
      try {
        const depthDesc = mode === "deep"
          ? "Investigación profunda con 4 secciones, tabla comparativa, ejemplos claros y 4 preguntas 'Pregunta :: Respuesta'"
          : "Resumen ágil y claro con 3 secciones clave, viñetas '**Concepto**: ==definición==' y 2 preguntas 'Pregunta :: Respuesta'";
        const wikiContext = wikiResults.length
          ? `\nFuentes de referencia:\n${wikiResults.map((w) => `- ${w.title}: ${w.extract}`).join("\n")}`
          : "";
        const prompt = `Crea un apunte de estudio en Markdown en español sobre: "${cleanQ}" (${mode === "deep" ? "Deep Research" : "Fast Research"}, fuente: ${scope}).
Formato: ${depthDesc}.${wikiContext}`;
        const res = await callGemini({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          temperature: 0.45,
          preferFast: true,
          disableThinking: mode !== "deep",
          maxOutputTokens: mode === "deep" ? 1600 : 900,
          timeoutMs: mode === "deep" ? 14000 : 8500,
        });
        if (res?.text) {
          return {
            title: wikiResults[0]?.title || cleanQ,
            summary: `Investigación (${mode === "deep" ? "Deep" : "Fast"} Research) sobre ${cleanQ}`,
            markdown: res.text.trim(),
            tags: [cleanQ.split(/\s+/)[0].toLowerCase(), "investigación"],
          };
        }
      } catch (err) {
        console.warn("Gemini Research tardó/falló, usando resultados de Wikipedia:", err);
      }
    }

    // Local + Wikipedia fallback
    if (wikiResults.length) {
      const main = wikiResults[0];
      const sentences = main.extract.split(/(?<=[.!?])\s+/).filter((s) => s.length > 15);
      const md = [
        `## 🌐 Investigación: ${main.title}`,
        sentences[0] ? `==${sentences[0]}==` : main.extract,
        `\n## Puntos clave encontrados`,
        ...sentences.slice(1, 6).map((s) => `- ${s}`),
        ...(wikiResults.length > 1
          ? [
              `\n## Temas relacionados`,
              ...wikiResults.slice(1).map((w) => `- **${w.title}**: ${w.extract.slice(0, 220)}`),
            ]
          : []),
        `\n## Repaso rápido`,
        `- ¿Qué es ${main.title}? :: ${sentences[0] || main.extract.slice(0, 160)}`,
        main.url ? `\n> 🔗 Fuente: [${main.title} en Wikipedia](${main.url})` : "",
      ].filter(Boolean).join("\n");

      return {
        title: main.title,
        summary: (sentences[0] || main.extract).slice(0, 140),
        markdown: md,
        tags: [main.title.split(/\s+/)[0].toLowerCase(), "web"],
      };
    }

    throw new Error("No se encontraron fuentes para ese tema. Prueba con otro término o conecta Gemini IA.");
  }

  async function importFromUrl(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!/^https?:\/\//i.test(url)) throw new Error("Ingresa una URL válida que empiece con https://");

    const isYouTube = /youtube\.com|youtu\.be/i.test(url);
    let title = "";
    let fetchedText = "";

    if (isYouTube) {
      try {
        const res = await fetchWithTimeout(`https://noembed.com/embed?url=${encodeURIComponent(url)}`, {}, 5000);
        if (res.ok) {
          const j = await res.json();
          title = j.title || "";
          fetchedText = `Video de YouTube: "${j.title || ""}" del canal ${j.author_name || "desconocido"}.`;
        }
      } catch (_) {}
    } else {
      // Try Jina Reader (free CORS-friendly clean article extractor)
      try {
        const res = await fetchWithTimeout(`https://r.jina.ai/${url}`, {}, 8000);
        if (res.ok) {
          const txt = await res.text();
          fetchedText = txt.slice(0, 5500);
          const tMatch = txt.match(/^Title:\s*(.+)$/m);
          if (tMatch) title = tMatch[1].trim();
        }
      } catch (_) {}
    }

    if (getApiKey()) {
      const prompt = `Crea apuntes de estudio estructurados en Markdown en español a partir de esta fuente (${isYouTube ? "Video de YouTube" : "Sitio web"}: ${url}).
Incluye: ## Resumen principal, ## Conceptos clave (con **Término**: ==explicación==), y 3 líneas "- Pregunta :: Respuesta".
Información extraída de la fuente:
${fetchedText || `URL: ${url}`}`;
      const res = await callGemini({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        temperature: 0.4,
        preferFast: true,
        disableThinking: true,
        maxOutputTokens: 1200,
      });
      if (res?.text) {
        return {
          title: title || (isYouTube ? "Apuntes de YouTube" : "Apuntes de Sitio Web"),
          summary: `Importado desde ${isYouTube ? "YouTube" : new URL(url).hostname}`,
          markdown: `${res.text.trim()}\n\n> 🔗 Fuente original: [${url}](${url})`,
          tags: [isYouTube ? "youtube" : "web"],
        };
      }
    }

    if (fetchedText) {
      const cleanLines = fetchedText.split("\n").map((l) => l.trim()).filter((l) => l.length > 25 && !l.startsWith("URL Source:") && !l.startsWith("Markdown Content:")).slice(0, 14);
      return {
        title: title || new URL(url).hostname,
        summary: `Importado desde ${url}`,
        markdown: `## 🔗 Fuente: ${title || url}\n\n${cleanLines.map((l) => `- ${l.slice(0, 260)}`).join("\n")}\n\n> 🔗 Enlace original: [${url}](${url})`,
        tags: [isYouTube ? "youtube" : "web"],
      };
    }

    return {
      title: isYouTube ? "Video de YouTube" : new URL(url).hostname,
      summary: `Referencia web: ${url}`,
      markdown: `## 🔗 Referencia guardada\n- **Enlace**: [${url}](${url})\n\n> 💡 Conecta tu API Key de Gemini para resumir automáticamente cualquier página o video.`,
      tags: [isYouTube ? "youtube" : "web"],
    };
  }

  async function importFromTextbook({ bookTitle, chapter }) {
    const title = String(bookTitle || "").trim();
    const chap = String(chapter || "").trim();
    if (!title) throw new Error("Escribe el nombre del libro o tema.");

    if (getApiKey()) {
      const prompt = `Actúa como profesor experto. Crea una guía de apuntes estructurada en Markdown en español del libro "${title}"${chap ? `, capítulo/tema: "${chap}"` : ""}.
Incluye: ## Ideas principales, ## Conceptos clave (formato "- **Término**: ==definición=="), ## Ejemplos o aplicaciones, y 3 líneas "- Pregunta :: Respuesta".`;
      const res = await callGemini({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        temperature: 0.45,
        preferFast: true,
        disableThinking: true,
        maxOutputTokens: 1300,
      });
      if (res?.text) {
        return {
          title: chap ? `${title}: ${chap}` : title,
          summary: `Guía de estudio basada en el libro "${title}"`,
          markdown: res.text.trim(),
          tags: ["libro", "lectura"],
        };
      }
    }

    // Fallback to Wikipedia research on the book/chapter
    return await researchWebTopic({ query: chap ? `${title} ${chap}` : title, scope: "books", mode: "fast" });
  }

  async function formatPastedText(rawText, titleHint = "") {
    const text = String(rawText || "").trim();
    if (text.length < 15) throw new Error("Pega un texto un poco más largo para organizarlo.");

    if (getApiKey()) {
      const prompt = `Organiza y transforma este texto copiado en apuntes de estudio impecables en Markdown en español (sin perder información importante):
- Crea subtítulos ## claros
- Destaca definiciones con **Término**: ==idea clave==
- Añade al final 3 preguntas de repaso con formato "- ¿Pregunta? :: Respuesta"

Texto original:
${text.slice(0, 6500)}`;
      const res = await callGemini({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        temperature: 0.3,
        preferFast: true,
        disableThinking: true,
        maxOutputTokens: 1400,
      });
      if (res?.text) {
        const firstH = res.text.match(/^##\s+(.+)$/m);
        return {
          title: titleHint || (firstH ? firstH[1].trim() : "Apunte organizado"),
          summary: stripTextSnippet(text),
          markdown: res.text.trim(),
          tags: ["texto-copiado"],
        };
      }
    }

    const paras = text.split(/\n+/).map((p) => p.trim()).filter((p) => p.length > 4);
    const md = [
      `## 📋 ${titleHint || "Resumen del texto copiado"}`,
      ...paras.map((p, i) => (i === 0 ? `==${p}==` : `- ${p}`)),
    ].join("\n");
    return {
      title: titleHint || paras[0].slice(0, 55),
      summary: stripTextSnippet(text),
      markdown: md,
      tags: ["texto-copiado"],
    };
  }

  function stripTextSnippet(t) {
    return String(t || "").replace(/\s+/g, " ").trim().slice(0, 130);
  }

  global.KnowAI = {
    MODEL_FALLBACK_CHAIN,
    getApiKey,
    setApiKey,
    getPreferredModel,
    setPreferredModel,
    getActiveModelName: () => discoveredBestModel || (getPreferredModel() !== "auto" ? getPreferredModel() : "gemini-2.5-flash"),
    listAvailableModels,
    testGeminiConnection,
    synthesizeSpeechAudio,
    normalizeText,
    shuffleArray,
    extractKnowledge,
    analyzeImageAttachment,
    generateQuizFromNote,
    gradeOpenAnswer,
    sendTutorChat,
    generateLearningPath,
    generateAudioScript,
    researchWebTopic,
    importFromUrl,
    importFromTextbook,
    formatPastedText,
  };
})(window);

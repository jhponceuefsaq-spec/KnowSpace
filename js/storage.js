/* ==========================================================================
   KnowSpace — LocalStorage + IndexedDB Persistence Layer
   Works seamlessly on both localhost and file:// (graceful fallback)
   ========================================================================== */

(function (global) {
  const DATA_KEY = "knowspace_personal_data_v1";
  const THEME_KEY = "knowspace_theme_v1";
  const IDB_NAME = "KnowSpaceAttachmentsDB";
  const IDB_STORE = "files";

  let idbPromise = null;
  let idbUnavailable = false;
  // In-memory / localStorage fallback map for environments where IndexedDB is blocked
  const FILE_FALLBACK_PREFIX = "knowspace_file_";

  function openIDB() {
    if (idbUnavailable || !global.indexedDB) {
      return Promise.reject(new Error("IndexedDB unavailable"));
    }
    if (idbPromise) return idbPromise;

    idbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          idbUnavailable = true;
          reject(req.error);
        };
      } catch (err) {
        idbUnavailable = true;
        reject(err);
      }
    });
    return idbPromise;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (!raw) {
        const seeded = global.KnowSeed.createSeedData();
        saveData(seeded);
        return seeded;
      }
      const parsed = JSON.parse(raw);
      // Ensure required arrays exist
      parsed.subjects = Array.isArray(parsed.subjects) ? parsed.subjects : [];
      parsed.folders = Array.isArray(parsed.folders) ? parsed.folders : [];
      parsed.notes = Array.isArray(parsed.notes) ? parsed.notes : [];
      parsed.decks = Array.isArray(parsed.decks) ? parsed.decks : [];
      parsed.quizzes = Array.isArray(parsed.quizzes) ? parsed.quizzes : [];
      parsed.paths = Array.isArray(parsed.paths) ? parsed.paths : [];
      parsed.audios = Array.isArray(parsed.audios) ? parsed.audios : [];
      parsed.stats = parsed.stats || { pomodoroSessions: 0, quizzesCompleted: 0, lastSessionGoal: "", totalXp: 0, streak: 1, gameScores: {} };

      // Non-destructive upgrade to V2 seed pack: add new default subjects/folders/notes once without touching user notes!
      if ((parsed.version || 1) < 2 && global.KnowSeed) {
        const seedV2 = global.KnowSeed.createSeedData();
        const existingSubjIds = new Set(parsed.subjects.map((s) => s.id));
        seedV2.subjects.forEach((s) => { if (!existingSubjIds.has(s.id)) parsed.subjects.push(s); });

        const existingFoldIds = new Set(parsed.folders.map((f) => f.id));
        seedV2.folders.forEach((f) => { if (!existingFoldIds.has(f.id)) parsed.folders.push(f); });

        const existingNoteIds = new Set(parsed.notes.map((n) => n.id));
        seedV2.notes.forEach((n) => { if (!existingNoteIds.has(n.id)) parsed.notes.push(n); });

        const existingDeckIds = new Set(parsed.decks.map((d) => d.id));
        seedV2.decks.forEach((d) => { if (!existingDeckIds.has(d.id)) parsed.decks.push(d); });

        parsed.version = 2;
        saveData(parsed);
      }
      return parsed;
    } catch (err) {
      console.error("Error loading data:", err);
      return global.KnowSeed.createSeedData();
    }
  }

  function saveData(data) {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
      return true;
    } catch (err) {
      console.error("Error saving data:", err);
      return false;
    }
  }

  function loadTheme() {
    return localStorage.getItem(THEME_KEY) || "light";
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  async function saveFileData(fileId, dataUrl) {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put({ id: fileId, dataUrl });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch (_) {
      // Graceful fallback to localStorage for smaller files
      try {
        localStorage.setItem(FILE_FALLBACK_PREFIX + fileId, dataUrl);
        return true;
      } catch (err) {
        console.warn("Could not persist large file in fallback storage:", err);
        return false;
      }
    }
  }

  async function getFileData(fileId) {
    try {
      const db = await openIDB();
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(fileId);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (record && record.dataUrl) return record.dataUrl;
    } catch (_) {
      // fall through
    }
    return localStorage.getItem(FILE_FALLBACK_PREFIX + fileId) || null;
  }

  async function deleteFileData(fileId) {
    try {
      const db = await openIDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(fileId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {}
    try {
      localStorage.removeItem(FILE_FALLBACK_PREFIX + fileId);
    } catch (_) {}
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  global.KnowStorage = {
    loadData,
    saveData,
    loadTheme,
    saveTheme,
    saveFileData,
    getFileData,
    deleteFileData,
    readFileAsDataURL,
    readFileAsText,
  };
})(window);

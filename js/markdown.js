/* ==========================================================================
   KnowSpace — Lightweight Safe Markdown Renderer & Flashcard Extractor
   ========================================================================== */

(function (global) {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderInline(text) {
    let s = escapeHtml(text);
    // Inline code first so we don't format inside code spans
    const codeSpans = [];
    s = s.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeSpans.length;
      codeSpans.push(`<code>${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // Links [text](https://...)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // Highlight ==text==
    s = s.replace(/==([^=]+)==/g, "<mark>$1</mark>");
    // Bold **text**
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic *text*
    s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, "$1<em>$2</em>");
    // Strikethrough ~~text~~
    s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    // Restore inline code
    s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeSpans[Number(i)]);
    return s;
  }

  function renderMarkdown(raw) {
    if (!raw || !raw.trim()) {
      return '<p class="muted-sm">Sin contenido todavía. Empieza a escribir para ver la vista previa.</p>';
    }

    const lines = raw.replace(/\r\n/g, "\n").split("\n");
    const html = [];
    let inCodeBlock = false;
    let codeLines = [];
    let listType = null; // 'ul' | 'ol'
    let inBlockquote = false;
    let quoteLines = [];
    let inTable = false;
    let tableRows = [];

    function flushList() {
      if (listType) {
        html.push(`</${listType}>`);
        listType = null;
      }
    }

    function flushQuote() {
      if (inBlockquote) {
        const inner = quoteLines.map((l) => `<p>${renderInline(l)}</p>`).join("");
        html.push(`<blockquote>${inner}</blockquote>`);
        inBlockquote = false;
        quoteLines = [];
      }
    }

    function flushTable() {
      if (inTable && tableRows.length) {
        let out = "<table><thead><tr>";
        const headers = tableRows[0];
        headers.forEach((cell) => {
          out += `<th>${renderInline(cell.trim())}</th>`;
        });
        out += "</tr></thead><tbody>";
        for (let r = 1; r < tableRows.length; r++) {
          out += "<tr>";
          tableRows[r].forEach((cell) => {
            out += `<td>${renderInline(cell.trim())}</td>`;
          });
          out += "</tr>";
        }
        out += "</tbody></table>";
        html.push(out);
        inTable = false;
        tableRows = [];
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Fenced code blocks
      if (line.trim().startsWith("```")) {
        flushList();
        flushQuote();
        flushTable();
        if (!inCodeBlock) {
          inCodeBlock = true;
          codeLines = [];
        } else {
          html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
          inCodeBlock = false;
          codeLines = [];
        }
        continue;
      }

      if (inCodeBlock) {
        codeLines.push(line);
        continue;
      }

      const trimmed = line.trim();

      // Blank line
      if (!trimmed) {
        flushList();
        flushQuote();
        flushTable();
        continue;
      }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushList();
        flushQuote();
        flushTable();
        html.push("<hr />");
        continue;
      }

      // Table row: | a | b |
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        flushList();
        flushQuote();
        const cells = trimmed.slice(1, -1).split("|");
        const isSeparator = cells.every((c) => /^[\s:-]+$/.test(c));
        if (!isSeparator) {
          inTable = true;
          tableRows.push(cells);
        }
        continue;
      } else {
        flushTable();
      }

      // Blockquote
      if (trimmed.startsWith(">")) {
        flushList();
        inBlockquote = true;
        quoteLines.push(trimmed.replace(/^>\s?/, ""));
        continue;
      } else {
        flushQuote();
      }

      // Headings
      const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        flushList();
        const level = hMatch[1].length;
        html.push(`<h${level}>${renderInline(hMatch[2])}</h${level}>`);
        continue;
      }

      // Checklist items: - [x] or - [ ]
      const taskMatch = trimmed.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/);
      if (taskMatch) {
        if (listType !== "ul") {
          flushList();
          listType = "ul";
          html.push("<ul>");
        }
        const checked = taskMatch[1].toLowerCase() === "x" ? "checked" : "";
        html.push(`<li class="task-item"><input type="checkbox" disabled ${checked} /> ${renderInline(taskMatch[2])}</li>`);
        continue;
      }

      // Unordered list
      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== "ul") {
          flushList();
          listType = "ul";
          html.push("<ul>");
        }
        html.push(`<li>${renderInline(ulMatch[1])}</li>`);
        continue;
      }

      // Ordered list
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (listType !== "ol") {
          flushList();
          listType = "ol";
          html.push("<ol>");
        }
        html.push(`<li>${renderInline(olMatch[1])}</li>`);
        continue;
      }

      flushList();
      html.push(`<p>${renderInline(trimmed)}</p>`);
    }

    if (inCodeBlock) {
      html.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
    }
    flushList();
    flushQuote();
    flushTable();

    return html.join("\n");
  }

  /**
   * Automatically extracts study flashcard pairs from a Markdown note:
   * 1) Explicit "Pregunta :: Respuesta" lines
   * 2) Definition bullets: "- **Término**: explicación"
   * 3) Headings "## Concepto" followed by the first descriptive paragraph
   */
  function extractFlashcardsFromMarkdown(raw) {
    const cards = [];
    const seen = new Set();
    const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");

    function pushCard(front, back) {
      const f = front.replace(/\*\*|==|`/g, "").trim();
      const b = back.replace(/\*\*|==|`/g, "").trim();
      if (!f || !b || f.length < 3 || b.length < 3) return;
      const key = f.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      cards.push({ front: f, back: b });
    }

    // Pass 1: Explicit Q :: A
    lines.forEach((line) => {
      const clean = line.replace(/^[-*•]\s+/, "").trim();
      const qa = clean.match(/^(.+?)\s*::\s*(.+)$/);
      if (qa) pushCard(qa[1], qa[2]);
    });

    // Pass 2: Bold term definitions (**Term**: Definition)
    lines.forEach((line) => {
      const clean = line.replace(/^[-*•]\s+/, "").trim();
      const def = clean.match(/^\*\*([^*]{2,80})\*\*\s*[:—-]\s*(.{8,})$/);
      if (def) pushCard(`¿Qué es / en qué consiste "${def[1].trim()}"?`, def[2].trim());
    });

    // Pass 3: If still few cards, extract ## / ### sections + first line
    if (cards.length < 4) {
      for (let i = 0; i < lines.length; i++) {
        const h = lines[i].trim().match(/^#{2,3}\s+(.+)$/);
        if (h) {
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
            const next = lines[j].trim();
            if (!next || next.startsWith("#") || next.startsWith("```") || next.startsWith("|")) continue;
            const cleaned = next.replace(/^[-*•>]\s+/, "").trim();
            if (cleaned.length >= 15) {
              pushCard(`Explica: ${h[1].trim()}`, cleaned);
              break;
            }
          }
        }
      }
    }

    return cards.slice(0, 20);
  }

  function stripMarkdown(raw) {
    return String(raw || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`=~|[\]()-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function readingStats(raw) {
    const plain = stripMarkdown(raw);
    const words = plain ? plain.split(/\s+/).length : 0;
    const mins = Math.max(1, Math.ceil(words / 180));
    return { words, mins };
  }

  global.KnowMarkdown = {
    escapeHtml,
    renderMarkdown,
    extractFlashcardsFromMarkdown,
    stripMarkdown,
    readingStats,
  };
})(window);

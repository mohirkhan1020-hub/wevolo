// ======================================================
// File: aide-features.js (Pro Mobile IDE Engine)
// Includes: CodeMirror 5 Pro Addons, Find & Replace, Code Folding,
// Formatter, Snippets, Upgraded Visual XML Designer & Secret Sealing
// ======================================================

let cmLoadingPromise = null;
let beautifyLoadingPromise = null;
const cmSessionCache = new Map();

export function getEditorPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem("wevlo_editor_prefs") || "null");
    return {
      fontSize: Number(p?.fontSize) || 13,
      wordWrap: !!p?.wordWrap,
      theme: p?.theme || "dracula",
      lineNumbers: p?.lineNumbers !== undefined ? !!p.lineNumbers : true
    };
  } catch {
    return { fontSize: 13, wordWrap: false, theme: "dracula", lineNumbers: true };
  }
}

export function updateEditorPref(key, val) {
  const prefs = getEditorPrefs();
  prefs[key] = val;
  localStorage.setItem("wevlo_editor_prefs", JSON.stringify(prefs));
  if (window.__wevloCM) {
    applyEditorPrefsToCM(window.__wevloCM, prefs);
  }
  return prefs;
}

export function applyEditorPrefsToCM(cm, prefs = getEditorPrefs()) {
  if (!cm) return;
  cm.setOption("theme", prefs.theme || "dracula");
  cm.setOption("lineWrapping", !!prefs.wordWrap);
  cm.setOption("lineNumbers", !!prefs.lineNumbers);
  const el = cm.getWrapperElement();
  if (el) {
    el.style.setProperty("font-size", `${prefs.fontSize || 13}px`, "important");
  }
  cm.refresh();
}

export async function ensureCodeMirror() {
  if (window.CodeMirror && window.CodeMirror.modes?.clike && window.CodeMirror.commands?.foldAll) {
    return window.CodeMirror;
  }
  if (cmLoadingPromise) return cmLoadingPromise;

  const base = "https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.20";
  const addCss = (href) => {
    if (document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    document.head.appendChild(l);
  };
  const addJs = (src, optional = false) =>
    new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = optional ? res : rej;
      document.head.appendChild(s);
    });

  cmLoadingPromise = (async () => {
    addCss(`${base}/codemirror.min.css`);
    addCss(`${base}/theme/dracula.min.css`);
    addCss(`${base}/theme/monokai.min.css`);
    addCss(`${base}/theme/material-darker.min.css`);
    addCss(`${base}/theme/eclipse.min.css`);
    addCss(`${base}/addon/hint/show-hint.min.css`);
    addCss(`${base}/addon/fold/foldgutter.min.css`);

    await addJs(`${base}/codemirror.min.js`);
    await addJs(`${base}/mode/clike/clike.min.js`);
    await addJs(`${base}/mode/xml/xml.min.js`);
    await addJs(`${base}/mode/groovy/groovy.min.js`);
    await addJs(`${base}/mode/javascript/javascript.min.js`);
    await addJs(`${base}/mode/css/css.min.js`);
    await addJs(`${base}/mode/htmlmixed/htmlmixed.min.js`);
    await addJs(`${base}/mode/dart/dart.min.js`, true);
    await addJs(`${base}/mode/python/python.min.js`, true);
    await addJs(`${base}/mode/yaml/yaml.min.js`, true);
    await addJs(`${base}/mode/markdown/markdown.min.js`, true);
    await addJs(`${base}/mode/properties/properties.min.js`, true);

    await addJs(`${base}/addon/edit/closebrackets.min.js`);
    await addJs(`${base}/addon/edit/matchbrackets.min.js`);
    await addJs(`${base}/addon/hint/show-hint.min.js`);
    await addJs(`${base}/addon/fold/foldcode.min.js`, true);
    await addJs(`${base}/addon/fold/foldgutter.min.js`, true);
    await addJs(`${base}/addon/fold/brace-fold.min.js`, true);
    await addJs(`${base}/addon/fold/xml-fold.min.js`, true);
    await addJs(`${base}/addon/fold/indent-fold.min.js`, true);
    await addJs(`${base}/addon/comment/comment.min.js`, true);
    await addJs(`${base}/addon/search/searchcursor.min.js`, true);
    await addJs(`${base}/addon/selection/active-line.min.js`, true);
    return window.CodeMirror;
  })();

  return cmLoadingPromise;
}

async function ensureBeautifier() {
  if (window.html_beautify && window.css_beautify && window.js_beautify) return true;
  if (beautifyLoadingPromise) return beautifyLoadingPromise;

  const base = "https://cdnjs.cloudflare.com/ajax/libs/js-beautify/1.15.1";
  const addJs = (src) =>
    new Promise((res, rej) => {
      if (document.querySelector(`script[src="${src}"]`)) return res();
      const s = document.createElement("script");
      s.src = src;
      s.onload = res;
      s.onerror = rej;
      document.head.appendChild(s);
    });

  beautifyLoadingPromise = Promise.all([
    addJs(`${base}/beautify.min.js`),
    addJs(`${base}/beautify-css.min.js`),
    addJs(`${base}/beautify-html.min.js`)
  ]).then(() => true);

  return beautifyLoadingPromise;
}

const HINTS_BY_TYPE = {
  java: [
    "Activity",
    "onCreate(Bundle savedInstanceState)",
    "setContentView(R.layout.activity_main);",
    "Toast.makeText(this, \"\", Toast.LENGTH_SHORT).show();",
    "Intent intent = new Intent(this, NextActivity.class);",
    "startActivity(intent);",
    "findViewById(R.id.)",
    "WebView",
    "LinearLayout",
    "TextView",
    "Button",
    "EditText",
    "SharedPreferences"
  ],
  kt: [
    "override fun onCreate(savedInstanceState: Bundle?)",
    "setContentView(R.layout.activity_main)",
    "Toast.makeText(this, \"\", Toast.LENGTH_SHORT).show()",
    "findViewById<Button>(R.id.)",
    "val intent = Intent(this, NextActivity::class.java)",
    "val layout = LinearLayout(this)",
    "Button(this).apply { }"
  ],
  dart: [
    "StatelessWidget",
    "StatefulWidget",
    "Scaffold(",
    "AppBar(title: const Text(''))",
    "Center(child: )",
    "ElevatedButton(onPressed: () {}, child: const Text(''))",
    "ListView.builder(",
    "setState(() {})",
    "Column(children: [])"
  ],
  py: [
    "from kivy.app import App",
    "from kivy.uix.button import Button",
    "from kivy.uix.label import Label",
    "from kivy.uix.boxlayout import BoxLayout",
    "def build(self):"
  ],
  xml: [
    "android:id=\"@+id/\"",
    "android:layout_width=\"match_parent\"",
    "android:layout_height=\"wrap_content\"",
    "android:orientation=\"vertical\"",
    "android:padding=\"16dp\"",
    "android:text=\"\"",
    "android:textColor=\"#0F172A\"",
    "android:background=\"#6D28D9\"",
    "<TextView",
    "<Button",
    "<EditText",
    "<WebView"
  ],
  gradle: [
    "implementation 'androidx.appcompat:appcompat:1.7.0'",
    "implementation 'com.google.android.material:material:1.12.0'",
    "compileSdk 34",
    "minSdk 24",
    "targetSdk 34"
  ],
  html: [
    "<!DOCTYPE html>",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />",
    "<link rel=\"stylesheet\" href=\"styles.css\" />",
    "<script src=\"script.js\"></script>",
    "<div class=\"\"></div>",
    "<button onclick=\"\"></button>"
  ],
  css: [
    "display: flex;",
    "flex-direction: column;",
    "justify-content: center;",
    "align-items: center;",
    "border-radius: 16px;",
    "background-color: #6d28d9;"
  ],
  js: [
    "document.getElementById(\"\")",
    "document.querySelector(\"\")",
    "addEventListener(\"click\", () => {})",
    "localStorage.setItem(\"\", \"\")",
    "console.log()",
    "async function () {}",
    "fetch(\"\")"
  ],
  yml: [
    "name: Build",
    "on:",
    "  workflow_dispatch:",
    "permissions:",
    "  contents: write",
    "jobs:",
    "  build:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - uses: actions/checkout@v4"
  ]
};

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getModeForFile(filePath = "") {
  if (filePath.endsWith(".java")) return "text/x-java";
  if (filePath.endsWith(".kt") || filePath.endsWith(".kts")) return "text/x-kotlin";
  if (filePath.endsWith(".dart")) return "application/dart";
  if (filePath.endsWith(".py")) return "text/x-python";
  if (filePath.endsWith(".yaml") || filePath.endsWith(".yml")) return "text/x-yaml";
  if (filePath.endsWith(".md")) return "text/x-markdown";
  if (filePath.endsWith(".properties") || filePath.endsWith(".spec")) return "text/x-properties";
  if (filePath.endsWith(".json")) return "application/json";
  if (filePath.endsWith(".xml")) return "application/xml";
  if (filePath.endsWith(".gradle")) return "text/x-groovy";
  if (filePath.endsWith(".css")) return "text/css";
  if (filePath.endsWith(".js")) return "text/javascript";
  return "htmlmixed";
}

function saveCurrentCmSession() {
  const prev = window.__wevloCM;
  const prevHost = window.__wevloCMHostId;
  const prevPath = window.__wevloCMPath;
  if (!prev || !prevHost || !prevPath) return;
  try {
    cmSessionCache.set(`${prevHost}::${prevPath}`, {
      lastVal: prev.getValue(),
      history: prev.getHistory(),
      cursor: prev.getCursor(),
      scroll: prev.getScrollInfo()
    });
  } catch {}
}

export async function mountCodeMirror({ hostId, value, filePath, errorLines = [], onChange, onCursor }) {
  const host = document.getElementById(hostId);
  if (!host) return null;

  saveCurrentCmSession();
  const CM = await ensureCodeMirror();
  const latestHost = document.getElementById(hostId);
  if (!latestHost) return null;

  const prefs = getEditorPrefs();
  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const valStr = value || "";

  latestHost.innerHTML = "";
  const cm = CM(latestHost, {
    value: valStr,
    mode: getModeForFile(filePath),
    theme: prefs.theme || "dracula",
    lineNumbers: !!prefs.lineNumbers,
    lineWrapping: !!prefs.wordWrap,
    foldGutter: true,
    gutters: ["CodeMirror-linenumbers", "CodeMirror-foldgutter"],
    styleActiveLine: true,
    inputStyle: isTouch ? "contenteditable" : "textarea",
    spellcheck: false,
    autocorrect: false,
    autocapitalize: false,
    autoCloseBrackets: true,
    matchBrackets: true,
    tabSize: 2,
    indentUnit: 2,
    extraKeys: {
      "Ctrl-Space": (editor) => showAndroidHints(editor, filePath),
      "Ctrl-/": (editor) => editor.toggleComment && editor.toggleComment(),
      "Ctrl-F": () => window.toggleWevloFindBar?.(true)
    }
  });

  cm.setSize("100%", "100%");
  applyEditorPrefsToCM(cm, prefs);

  // Restore undo history & scroll if content hasn't changed externally
  const cached = cmSessionCache.get(`${hostId}::${filePath}`);
  if (cached && cached.lastVal === valStr) {
    try {
      if (cached.history) cm.setHistory(cached.history);
      if (cached.cursor) cm.setCursor(cached.cursor);
      if (cached.scroll) setTimeout(() => cm.scrollTo(cached.scroll.left, cached.scroll.top), 30);
    } catch {}
  }

  cm.on("change", () => {
    onChange(cm.getValue());
    saveCurrentCmSession();
  });
  cm.on("cursorActivity", () => {
    const cur = cm.getCursor();
    if (onCursor) onCursor(cur.line + 1, cur.ch + 1);
  });

  errorLines.forEach((ln) => {
    if (ln > 0 && ln <= cm.lineCount()) {
      cm.addLineClass(ln - 1, "background", "bg-rose-500/20");
    }
  });

  setTimeout(() => cm.refresh(), 60);
  window.__wevloCM = cm;
  window.__wevloCMPath = filePath;
  window.__wevloCMHostId = hostId;
  return cm;
}

// ======================================================
// Find & Replace Mobile Engine
// ======================================================
let lastSearchQuery = "";
let lastSearchCursor = null;

window.wevloFindAct = (act) => {
  const cm = window.__wevloCM;
  const qInp = document.getElementById("wevloFindQuery");
  const rInp = document.getElementById("wevloReplaceQuery");
  const stat = document.getElementById("wevloFindCount");
  if (!cm || !qInp) return;

  const query = qInp.value;
  if (!query) {
    if (stat) stat.textContent = "0";
    return;
  }

  // Count matches
  try {
    const cntCur = cm.getSearchCursor(query, { line: 0, ch: 0 }, { caseFold: true });
    let total = 0;
    while (cntCur.findNext()) total++;
    if (stat) stat.textContent = `${total}`;
  } catch {}

  if (act === "next" || act === "prev") {
    const rev = act === "prev";
    if (!lastSearchCursor || lastSearchQuery !== query) {
      lastSearchQuery = query;
      lastSearchCursor = cm.getSearchCursor(query, cm.getCursor(), { caseFold: true });
    }
    let found = rev ? lastSearchCursor.findPrevious() : lastSearchCursor.findNext();
    if (!found) {
      lastSearchCursor = cm.getSearchCursor(
        query,
        rev ? { line: cm.lineCount() - 1, ch: 99999 } : { line: 0, ch: 0 },
        { caseFold: true }
      );
      found = rev ? lastSearchCursor.findPrevious() : lastSearchCursor.findNext();
    }
    if (found) {
      cm.setSelection(lastSearchCursor.from(), lastSearchCursor.to());
      cm.scrollIntoView({ from: lastSearchCursor.from(), to: lastSearchCursor.to() }, 100);
    } else {
      window.showToast?.("No match found", "info");
    }
  } else if (act === "replace") {
    const rep = rInp?.value ?? "";
    if (cm.getSelection().toLowerCase() === query.toLowerCase()) {
      cm.replaceSelection(rep);
    }
    window.wevloFindAct("next");
  } else if (act === "replaceAll") {
    const rep = rInp?.value ?? "";
    const cur = cm.getSearchCursor(query, { line: 0, ch: 0 }, { caseFold: true });
    let replaced = 0;
    cm.operation(() => {
      while (cur.findNext()) {
        cur.replace(rep);
        replaced++;
      }
    });
    window.showToast?.(`Replaced ${replaced} occurrence(s)!`, "success");
    if (stat) stat.textContent = "0";
  }
};

export function renderFindReplaceBarHtml() {
  return `
    <div id="wevloFindBar" class="hidden bg-[#1e1a3a] border-b border-[#342f61] px-2.5 py-2 space-y-1.5 text-xs shrink-0">
      <div class="flex items-center gap-1.5">
        <input id="wevloFindQuery" oninput="wevloFindAct('count')" onkeydown="if(event.key==='Enter') wevloFindAct('next')" placeholder="Find..." class="flex-1 min-w-0 bg-[#121024] border border-[#3a3469] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-violet-500" />
        <span id="wevloFindCount" class="text-[10px] font-bold text-purple-300 px-1.5 shrink-0">0</span>
        <button type="button" onclick="wevloFindAct('prev')" class="px-2.5 py-1.5 rounded-xl bg-[#27234a] font-bold text-slate-200">↑</button>
        <button type="button" onclick="wevloFindAct('next')" class="px-2.5 py-1.5 rounded-xl bg-[#27234a] font-bold text-slate-200">↓</button>
        <button type="button" onclick="toggleWevloFindBar(false)" class="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 font-bold">✕</button>
      </div>
      <div class="flex items-center gap-1.5">
        <input id="wevloReplaceQuery" placeholder="Replace with..." class="flex-1 min-w-0 bg-[#121024] border border-[#3a3469] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-violet-500" />
        <button type="button" onclick="wevloFindAct('replace')" class="px-3 py-1.5 rounded-xl bg-violet-600/40 text-purple-100 font-bold shrink-0">Replace</button>
        <button type="button" onclick="wevloFindAct('replaceAll')" class="px-3 py-1.5 rounded-xl btn-purple font-bold shrink-0">All</button>
      </div>
    </div>`;
}

window.toggleWevloFindBar = (forceOpen = null) => {
  const bar = document.getElementById("wevloFindBar");
  if (!bar) return;
  const open = forceOpen !== null ? forceOpen : bar.classList.contains("hidden");
  bar.classList.toggle("hidden", !open);
  if (open) {
    const sel = window.__wevloCM?.getSelection();
    const q = document.getElementById("wevloFindQuery");
    if (q) {
      if (sel && !sel.includes("\n")) q.value = sel;
      q.focus();
    }
  } else {
    window.__wevloCM?.focus();
  }
};

export async function runEditorToolbarAction(action, showToast) {
  const cm = window.__wevloCM;
  if (!cm) return;
  const filePath = window.__wevloCMPath || "";

  if (action === "all") {
    cm.execCommand("selectAll");
    cm.focus();
  } else if (action === "clear") {
    cm.setValue("");
    cm.focus();
    showToast?.("Editor cleared!", "info");
  } else if (action === "copy") {
    const txt = cm.getSelection() || cm.getValue();
    try {
      await navigator.clipboard.writeText(txt);
      showToast?.("Code copied!", "success");
    } catch {
      showToast?.("Clipboard permission denied!", "error");
    }
  } else if (action === "paste") {
    try {
      const txt = await navigator.clipboard.readText();
      if (!txt) return showToast?.("Clipboard is empty!", "error");
      cm.replaceSelection(txt);
      cm.focus();
      showToast?.("Code pasted!", "success");
    } catch {
      showToast?.("Clipboard blocked by browser. Use keyboard paste.", "error");
    }
  } else if (action === "undo") {
    cm.undo();
    cm.focus();
  } else if (action === "redo") {
    cm.redo();
    cm.focus();
  } else if (action === "find") {
    window.toggleWevloFindBar?.();
  } else if (action === "comment") {
    if (cm.toggleComment) {
      cm.toggleComment();
    } else {
      const cur = cm.getCursor();
      const ln = cm.getLine(cur.line);
      const next = ln.trimStart().startsWith("//") ? ln.replace(/\/\/\s?/, "") : "// " + ln;
      cm.replaceRange(next, { line: cur.line, ch: 0 }, { line: cur.line, ch: ln.length });
    }
    cm.focus();
  } else if (action === "duplicate") {
    const cur = cm.getCursor();
    const ln = cm.getLine(cur.line);
    cm.replaceRange("\n" + ln, { line: cur.line, ch: ln.length });
    cm.setCursor({ line: cur.line + 1, ch: cur.ch });
    cm.focus();
  } else if (action === "gotoline") {
    const raw = prompt(`Go to line (1 - ${cm.lineCount()}):`);
    const n = parseInt(raw, 10);
    if (Number.isFinite(n) && n >= 1) {
      const target = Math.min(cm.lineCount() - 1, n - 1);
      cm.setCursor(target, 0);
      cm.scrollIntoView({ line: target, ch: 0 }, 120);
      cm.focus();
    }
  } else if (action === "wrap") {
    const prefs = getEditorPrefs();
    const next = updateEditorPref("wordWrap", !prefs.wordWrap);
    showToast?.(next.wordWrap ? "Word Wrap: ON" : "Word Wrap: OFF", "info");
  } else if (action === "zoomIn" || action === "zoomOut") {
    const prefs = getEditorPrefs();
    const nextSize = Math.min(22, Math.max(10, prefs.fontSize + (action === "zoomIn" ? 1 : -1)));
    updateEditorPref("fontSize", nextSize);
    showToast?.(`Font Size: ${nextSize}px`, "info");
  } else if (action === "foldAll") {
    cm.foldAll?.();
  } else if (action === "unfoldAll") {
    cm.unfoldAll?.();
  } else if (action === "format") {
    try {
      const raw = cm.getValue();
      let formatted = raw;
      if (filePath.endsWith(".json")) {
        formatted = JSON.stringify(JSON.parse(raw), null, 2);
      } else {
        await ensureBeautifier();
        if (filePath.endsWith(".css")) {
          formatted = window.css_beautify(raw, { indent_size: 2 });
        } else if (filePath.endsWith(".html") || filePath.endsWith(".xml")) {
          formatted = window.html_beautify(raw, { indent_size: 2, wrap_attributes: "auto" });
        } else {
          formatted = window.js_beautify(raw, { indent_size: 2, brace_style: "collapse" });
        }
      }
      if (formatted !== raw) {
        const cur = cm.getCursor();
        cm.setValue(formatted);
        cm.setCursor(cur);
        showToast?.("✨ Code formatted!", "success");
      } else {
        showToast?.("Code is already clean!", "info");
      }
    } catch (e) {
      showToast?.("Format error: " + e.message, "error");
    }
  }
}

export function showAndroidHints(cm, filePath) {
  const CM = window.CodeMirror;
  if (!CM || !cm) return;
  const cur = cm.getCursor();
  const token = cm.getTokenAt(cur);
  const word = token.string.trim();
  const ext = (filePath || "").split(".").pop();
  const pool = [...(HINTS_BY_TYPE[ext === "yaml" ? "yml" : ext === "kts" ? "kt" : ext] || HINTS_BY_TYPE.java)];

  // Live file symbol extraction (variables, functions, R.id.*)
  const fileWords = new Set();
  const txt = cm.getValue() || "";
  const idMatches = txt.match(/[A-Za-z_][A-Za-z0-9_]{2,}/g) || [];
  for (const w of idMatches.slice(0, 150)) {
    if (w !== word && !pool.includes(w)) fileWords.add(w);
  }
  const combined = [...pool, ...Array.from(fileWords)];
  const matches = word ? combined.filter((h) => h.toLowerCase().includes(word.toLowerCase())) : combined;

  CM.showHint(
    cm,
    () => ({
      list: matches.length ? matches.slice(0, 25) : pool,
      from: CM.Pos(cur.line, token.start),
      to: CM.Pos(cur.line, token.end)
    }),
    { completeSingle: false }
  );
}

// ======================================================
// Upgraded Visual XML Designer
// ======================================================
window.copyXmlBoilerplate = (xmlStr) => {
  try {
    const doc = new DOMParser().parseFromString(xmlStr || "", "text/xml");
    const els = Array.from(doc.querySelectorAll("[android\\:id], *")).filter((el) => el.getAttribute("android:id"));
    if (!els.length) return window.showToast?.("Add android:id to widgets first!", "info");
    const lines = els.map((el) => {
      const id = el.getAttribute("android:id").replace(/^@\+?id\//, "");
      return `${el.tagName} ${id} = findViewById(R.id.${id});`;
    });
    navigator.clipboard?.writeText(lines.join("\n"));
    window.showToast?.(`Copied ${lines.length} findViewById line(s)!`, "success");
  } catch {
    window.showToast?.("Could not parse XML IDs", "error");
  }
};

export function renderVisualXmlDesigner(xmlStr, selectedIdx = 0) {
  let doc;
  try {
    doc = new DOMParser().parseFromString(xmlStr || "<LinearLayout/>", "text/xml");
    if (doc.querySelector("parsererror")) throw new Error();
  } catch {
    return `<div class="p-6 text-center text-rose-400 text-xs font-bold">Invalid XML syntax — fix tags in Code view first.</div>`;
  }

  const widgets = Array.from(
    doc.querySelectorAll("TextView, Button, EditText, ImageView, Switch, CheckBox, WebView, ProgressBar")
  );
  const attr = (el, name, def = "") => el.getAttribute("android:" + name) || def;
  const sel = widgets[selectedIdx] || null;

  const previewHtml = widgets.length
    ? widgets
        .map((w, idx) => {
          const tag = w.tagName;
          const txt = escapeHtml(attr(w, "text", tag));
          const color = escapeHtml(attr(w, "textColor", tag === "Button" ? "#FFFFFF" : "#0F172A"));
          const bg = escapeHtml(attr(w, "background", tag === "Button" ? "#6D28D9" : "transparent"));
          const ring = idx === selectedIdx ? "ring-2 ring-amber-400" : "";
          if (tag === "Button") {
            return `<button onclick="selectXmlWidget(${idx})" style="background:${bg};color:${color}" class="w-full py-2.5 px-4 rounded-xl font-bold text-xs shadow ${ring}">${txt}</button>`;
          }
          if (tag === "EditText") {
            return `<div onclick="selectXmlWidget(${idx})" class="w-full border border-slate-300 bg-white rounded-xl px-3 py-2 text-xs text-slate-400 text-left ${ring}">${txt || "Input..."}</div>`;
          }
          if (tag === "ImageView") {
            return `<div onclick="selectXmlWidget(${idx})" class="w-20 h-20 mx-auto rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center text-xs font-bold ${ring}">IMG</div>`;
          }
          if (tag === "WebView") {
            return `<div onclick="selectXmlWidget(${idx})" class="w-full h-24 rounded-xl border border-slate-300 bg-slate-100 text-slate-500 flex items-center justify-center text-xs font-bold ${ring}">🌐 WebView</div>`;
          }
          if (tag === "ProgressBar") {
            return `<div onclick="selectXmlWidget(${idx})" class="w-8 h-8 rounded-full border-4 border-purple-200 border-t-purple-600 ${ring}"></div>`;
          }
          return `<p onclick="selectXmlWidget(${idx})" style="color:${color}" class="text-sm font-bold py-1 px-2 rounded ${ring}">${txt}</p>`;
        })
        .join("")
    : `<p class="text-xs text-slate-400">No widgets yet — tap "+ Add" above!</p>`;

  return `
    <div class="flex-1 overflow-y-auto p-3 space-y-3 bg-[#121024]">
      <div class="flex items-center justify-between gap-2">
        <div class="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          ${["TextView", "Button", "EditText", "ImageView", "Switch", "WebView", "ProgressBar"]
            .map((t) => `<button onclick="addXmlWidget('${t}')" class="px-3 py-1.5 rounded-xl bg-[#242047] hover:bg-purple-600 text-xs font-bold text-purple-200 shrink-0">+ ${t}</button>`)
            .join("")}
        </div>
        <button onclick='copyXmlBoilerplate(${JSON.stringify(xmlStr || "")})' class="px-3 py-1.5 rounded-xl bg-emerald-600/25 text-emerald-300 text-[11px] font-bold shrink-0">📋 IDs</button>
      </div>

      <div class="bg-[#1b1836] rounded-3xl p-4 flex justify-center border border-[#2d2854]">
        <div class="w-[240px] min-h-[320px] bg-[#f8f7fc] text-slate-900 rounded-[28px] border-[6px] border-slate-950 shadow-2xl overflow-hidden flex flex-col">
          <div class="bg-purple-700 text-white text-[11px] font-bold px-4 py-2">Android Layout Preview</div>
          <div class="flex-1 p-4 flex flex-col justify-center items-center gap-3">${previewHtml}</div>
        </div>
      </div>

      ${
        sel
          ? `<div class="bg-[#191632] border border-[#2f2a57] rounded-2xl p-3.5 space-y-2.5 text-xs">
              <div class="flex justify-between items-center">
                <b class="text-purple-300">&lt;${sel.tagName}&gt;</b>
                <div class="flex items-center gap-2">
                  <button onclick="moveXmlWidget(${selectedIdx}, -1)" class="px-2 py-1 rounded bg-[#27234a] text-slate-200 font-bold">↑</button>
                  <button onclick="moveXmlWidget(${selectedIdx}, 1)" class="px-2 py-1 rounded bg-[#27234a] text-slate-200 font-bold">↓</button>
                  <button onclick="deleteXmlWidget(${selectedIdx})" class="text-rose-400 font-bold px-2">Remove</button>
                </div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="text-slate-400">Text</label>
                  <input value="${escapeHtml(attr(sel, "text"))}" oninput="updateXmlWidgetProp(${selectedIdx},'text',this.value)" class="w-full mt-1 bg-[#121024] border border-[#342f61] rounded-lg px-2.5 py-1.5 text-white" />
                </div>
                <div>
                  <label class="text-slate-400">ID (@+id/...)</label>
                  <input value="${escapeHtml(attr(sel, "id"))}" oninput="updateXmlWidgetProp(${selectedIdx},'id',this.value)" placeholder="@+id/btnSubmit" class="w-full mt-1 bg-[#121024] border border-[#342f61] rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
                <div>
                  <label class="text-slate-400">Text Color</label>
                  <input value="${escapeHtml(attr(sel, "textColor", "#0F172A"))}" oninput="updateXmlWidgetProp(${selectedIdx},'textColor',this.value)" class="w-full mt-1 bg-[#121024] border border-[#342f61] rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
                <div>
                  <label class="text-slate-400">Text Size (sp)</label>
                  <input value="${escapeHtml(attr(sel, "textSize", "16sp"))}" oninput="updateXmlWidgetProp(${selectedIdx},'textSize',this.value)" class="w-full mt-1 bg-[#121024] border border-[#342f61] rounded-lg px-2.5 py-1.5 text-white font-mono" />
                </div>
              </div>
            </div>`
          : ""
      }
    </div>`;
}

export async function encryptGithubSecret(publicKeyB64, secretValue) {
  if (!window.sodium) {
    await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/libsodium-wrappers@0.7.15/dist/browsers/sodium.min.js";
      s.onload = res;
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  await window.sodium.ready;
  const binKey = window.sodium.from_base64(publicKeyB64, window.sodium.base64_variants.ORIGINAL);
  const binSec = window.sodium.from_string(secretValue);
  return window.sodium.to_base64(window.sodium.crypto_box_seal(binSec, binKey), window.sodium.base64_variants.ORIGINAL);
}
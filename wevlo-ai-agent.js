// === START OF FILE: wevlo-ai-agent.js (v3 FULL WORKING) — PART 1 OF 3 ===
// Raw <wevlo_file> Protocol + Auto-Continue + Smart Web/GitHub Context + Empty-File Detector

const AI_PROVIDERS = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    badge: "✨ Gemini",
    keyPlaceholder: "AIzaSy...",
    helpUrl: "https://aistudio.google.com/apikey",
    defaultModel: "gemini-2.5-flash",
    models: [
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "gemini-2.5-flash-lite"
    ]
  },
  groq: {
    id: "groq",
    name: "Groq Cloud (Ultra Fast)",
    badge: "⚡ Groq",
    keyPlaceholder: "gsk_...",
    helpUrl: "https://console.groq.com/keys",
    defaultModel: "openai/gpt-oss-120b",
    models: [
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "qwen/qwen3.8-27b"
    ]
  },
  openai: {
    id: "openai",
    name: "OpenAI (ChatGPT)",
    badge: "🤖 OpenAI",
    keyPlaceholder: "sk-...",
    helpUrl: "https://platform.openai.com/api-keys",
    defaultModel: "gpt-5-mini",
    models: [
      "gpt-6.2-sol",
      "gpt-6-luna",
      "gpt-5-mini",
      "gpt-5",
      "gpt-4o-mini"
    ]
  }
};

const AI_PERSONAS = {
  auto: {
    id: "auto",
    label: "✨ Smart Auto",
    desc: "App builder + daily assistant",
    instruction: "Automatically adapt: act as a friendly, practical daily assistant for general prompts and as a senior full-stack software engineer/app builder for coding prompts."
  },
  architect: {
    id: "architect",
    label: "🏗 App Architect",
    desc: "Clean UI & multi-file apps",
    instruction: "Act as a Senior Mobile & Web Architect. Design polished, modern, responsive UIs and complete runnable code for Web, Android (Java/Kotlin/Flutter), Capacitor, and Python."
  },
  doctor: {
    id: "doctor",
    label: "🩺 Code Doctor",
    desc: "Deep bug & build fixer",
    instruction: "Act as an expert Debugger & Build Engineer. Inspect all project files, detect empty/broken files or build errors, and output complete fixed code."
  },
  daily: {
    id: "daily",
    label: "🌟 Daily Coach",
    desc: "Writing, study & life help",
    instruction: "Act as a warm, insightful personal assistant & life/productivity coach. Help with daily planning, writing, learning, and problem-solving."
  }
};

function loadAiSettings() {
  const saved = JSON.parse(localStorage.getItem("wevlo_ai_settings") || "null");
  return {
    provider: saved?.provider || "gemini",
    autoApply: saved?.autoApply !== undefined ? !!saved.autoApply : true,
    autoCommitGithub: saved?.autoCommitGithub !== undefined ? !!saved.autoCommitGithub : true,
    streamEnabled: saved?.streamEnabled !== undefined ? !!saved.streamEnabled : true,
    mode: saved?.mode || "auto", // "auto" | "agent" | "chat"
    persona: saved?.persona || "auto",
    speechLang: saved?.speechLang || "bn-BD",
    customMemory: saved?.customMemory || "",
    keys: {
      gemini: saved?.keys?.gemini || "",
      groq: saved?.keys?.groq || "",
      openai: saved?.keys?.openai || ""
    },
    models: {
      gemini: saved?.models?.gemini || AI_PROVIDERS.gemini.defaultModel,
      groq: saved?.models?.groq || AI_PROVIDERS.groq.defaultModel,
      openai: saved?.models?.openai || AI_PROVIDERS.openai.defaultModel
    },
    fetchedModels: saved?.fetchedModels || {}
  };
}

function loadAiThreads() {
  const savedThreads = JSON.parse(localStorage.getItem("wevlo_ai_threads") || "null");
  if (Array.isArray(savedThreads) && savedThreads.length > 0) {
    return savedThreads;
  }
  const oldMsgs = JSON.parse(localStorage.getItem("wevlo_ai_messages") || "[]");
  const firstTitle =
    oldMsgs.find((m) => m.role === "user")?.content?.slice(0, 34) || "New Conversation";
  return [
    {
      id: "chat_" + Date.now(),
      title: firstTitle,
      pinned: false,
      updatedAt: new Date().toLocaleTimeString(),
      messages: Array.isArray(oldMsgs) ? oldMsgs : []
    }
  ];
}

const initialThreads = loadAiThreads();
const savedActiveId = localStorage.getItem("wevlo_ai_active_thread");
const activeThreadObj =
  initialThreads.find((t) => t.id === savedActiveId) || initialThreads[0];

const aiState = {
  settings: loadAiSettings(),
  threads: initialThreads,
  activeThreadId: activeThreadObj.id,
  threadSearch: "",
  historyOpen: false,
  drawerOpen: false,
  settingsTabOpen: false,
  busy: false,
  streamingText: "",
  statusText: "",
  abortCtrl: null,
  listening: false,
  speakingMsgId: null,
  editingMsgIdx: null,
  pendingAttachments: [],
  snapshots: JSON.parse(localStorage.getItem("wevlo_ai_snapshots") || "[]"),
  inputDraft: ""
};

function getActiveThread() {
  let t = aiState.threads.find((x) => x.id === aiState.activeThreadId);
  if (!t) {
    if (!aiState.threads.length) {
      aiState.threads.push({
        id: "chat_" + Date.now(),
        title: "New Conversation",
        pinned: false,
        updatedAt: new Date().toLocaleTimeString(),
        messages: []
      });
    }
    t = aiState.threads[0];
    aiState.activeThreadId = t.id;
  }
  return t;
}

function saveAiSettings() {
  localStorage.setItem("wevlo_ai_settings", JSON.stringify(aiState.settings));
}

function saveAiThreads() {
  const trimmed = aiState.threads.slice(0, 25).map((t) => ({
    ...t,
    messages: (t.messages || []).slice(-45)
  }));
  aiState.threads = trimmed;
  try {
    localStorage.setItem("wevlo_ai_threads", JSON.stringify(trimmed));
  } catch {
    const light = trimmed.map((t) => ({
      ...t,
      messages: t.messages.map((m) => ({
        ...m,
        attachments: (m.attachments || []).map((a) => ({
          name: a.name,
          isImage: a.isImage
        }))
      }))
    }));
    localStorage.setItem("wevlo_ai_threads", JSON.stringify(light));
  }
  localStorage.setItem("wevlo_ai_active_thread", aiState.activeThreadId);
}

function saveAiSnapshots() {
  aiState.snapshots = aiState.snapshots.slice(-12);
  localStorage.setItem("wevlo_ai_snapshots", JSON.stringify(aiState.snapshots));
}

function aiToBase64(str) {
  let bin = "";
  new TextEncoder().encode(str || "").forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

function aiFromBase64(b64) {
  const clean = (b64 || "").replace(/\s/g, "");
  if (!clean) return "";
  const binStr = atob(clean);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function escapeAiHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ======================================================
// Dynamic Model Fetcher
// ======================================================
async function fetchProviderModels(providerId) {
  const key = (aiState.settings.keys[providerId] || "").trim();
  if (!key) throw new Error(`Please enter your ${AI_PROVIDERS[providerId]?.name || providerId} API Key first.`);

  let list = [];
  if (providerId === "gemini") {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
      headers: { "x-goog-api-key": key }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    list = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m) => (m.name || "").replace(/^models\//, ""))
      .filter(Boolean);
  } else if (providerId === "groq") {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { Authorization: "Bearer " + key }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    list = (data.data || [])
      .map((m) => m.id)
      .filter((id) => id && !/whisper|guard/i.test(id));
  } else if (providerId === "openai") {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: "Bearer " + key }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    list = (data.data || [])
      .map((m) => m.id)
      .filter((id) => id && /^(gpt-|o[1-9]|chatgpt)/i.test(id) && !/image|audio|realtime|transcribe|tts/i.test(id))
      .sort();
  }

  if (list.length > 0) {
    aiState.settings.fetchedModels[providerId] = list.slice(0, 40);
    if (!list.includes(aiState.settings.models[providerId])) {
      aiState.settings.models[providerId] = list[0];
    }
    saveAiSettings();
  }
  return list;
}

// ======================================================
// Smart Project & GitHub Context Collector (Web + Mobile + Empty Files)
// ======================================================
async function ghApiDirect(path, options = {}) {
  const st = window.state;
  if (!st?.githubToken) throw new Error("GitHub not connected");
  const res = await fetch("https://api.github.com" + path, {
    cache: "no-store",
    ...options,
    headers: {
      Authorization: "Bearer " + st.githubToken,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `GitHub Error (${res.status})`);
  return data;
}

function isTextCodeFile(path = "") {
  return /\.(html?|css|scss|jsx?|tsx?|ts|java|kt|kts|dart|py|xml|json|ya?ml|gradle|properties|spec|md|txt|php|sql)$/i.test(path);
}

async function collectStudioContext(includeExtraGhFiles = true) {
  const st = window.state || {};
  const activeLocalProj = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0] || null;

  if (window.__wevloCM) {
    const liveVal = window.__wevloCM.getValue();
    if (window.__wevloCMHostId === "ghCmHost" && st.ghIdeActivePath) {
      st.ghIdeContent = liveVal;
      if (!st.ghDrafts) st.ghDrafts = {};
      st.ghDrafts[`${st.selectedGhRepo || ""}::${st.ghIdeActivePath}`] = liveVal;
    } else if (window.__wevloCMHostId === "proCmHost" && activeLocalProj && st.edActiveFile) {
      const f = activeLocalProj.files?.find((x) => x.name === st.edActiveFile);
      if (f) f.content = liveVal;
    }
  }

  const ctx = {
    route: st.route || "#/",
    developerName: st.profile?.name || "",
    githubConnected: !!st.githubToken,
    githubUser: st.githubUser?.login || "",
    activeTarget: st.selectedGhRepo && st.githubToken && (st.ghIdeOpen || st.route === "#/github-build" || !activeLocalProj)
      ? "github"
      : activeLocalProj
      ? "local"
      : st.selectedGhRepo && st.githubToken
      ? "github"
      : "none",
    localProject: null,
    githubRepo: null
  };

  if (activeLocalProj) {
    const localFiles = Array.isArray(activeLocalProj.files) && activeLocalProj.files.length
      ? activeLocalProj.files.map((f) => ({
          name: f.name,
          isEmpty: !(f.content || "").trim(),
          content: (f.content || "").slice(0, 12000)
        }))
      : [
          { name: "index.html", isEmpty: !(activeLocalProj.html || "").trim(), content: (activeLocalProj.html || "").slice(0, 12000) },
          { name: "styles.css", isEmpty: !(activeLocalProj.css || "").trim(), content: (activeLocalProj.css || "").slice(0, 8000) },
          { name: "script.js", isEmpty: !(activeLocalProj.js || "").trim(), content: (activeLocalProj.js || "").slice(0, 8000) }
        ];
    ctx.localProject = {
      id: activeLocalProj.id,
      name: activeLocalProj.name,
      type: activeLocalProj.type,
      pkgName: activeLocalProj.pkgName || "",
      activeFile: st.edActiveFile || localFiles[0]?.name || "index.html",
      emptyFiles: localFiles.filter((f) => f.isEmpty).map((f) => f.name),
      files: localFiles
    };
  }

  if (st.selectedGhRepo && st.githubToken) {
    const branch = st.ghBranch || "main";
    // Auto-load tree if user hasn't opened IDE explorer yet
    if (!st.ghTreeFiles || st.ghTreeFiles.length === 0) {
      try {
        const tRes = await ghApiDirect(`/repos/${st.selectedGhRepo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
        st.ghTreeFiles = (tRes.tree || []).filter((t) => t.type === "blob").slice(0, 500);
      } catch {}
    }

    const blobs = st.ghTreeFiles || [];
    const treePaths = blobs.map((f) => f.path).slice(0, 140);
    const emptyFiles = blobs.filter((f) => f.size === 0).map((f) => f.path);
    const keySnippets = [];

    if (st.ghIdeActivePath && st.ghIdeContent !== undefined && isTextCodeFile(st.ghIdeActivePath)) {
      keySnippets.push({
        path: st.ghIdeActivePath,
        isEmpty: !st.ghIdeContent.trim(),
        content: st.ghIdeContent.slice(0, 14000),
        active: true
      });
    }

    // Include unsaved drafts
    const prefix = `${st.selectedGhRepo}::`;
    for (const [k, val] of Object.entries(st.ghDrafts || {})) {
      if (k.startsWith(prefix)) {
        const p = k.slice(prefix.length);
        if (p !== st.ghIdeActivePath && typeof val === "string") {
          keySnippets.push({ path: p, isEmpty: !val.trim(), content: val.slice(0, 10000), unsaved: true });
        }
      }
    }

    // Fetch website root files, mobile entry files, AND any empty files
    if (includeExtraGhFiles && blobs.length > 0) {
      const priorityCandidates = [
        "index.html",
        "styles.css",
        "style.css",
        "script.js",
        "app.js",
        "main.js",
        "src/index.html",
        "src/App.jsx",
        "src/App.js",
        "src/main.js",
        "www/index.html",
        "package.json",
        "app/build.gradle",
        "app/build.gradle.kts",
        "app/src/main/AndroidManifest.xml",
        "pubspec.yaml",
        "lib/main.dart",
        "capacitor.config.json",
        "buildozer.spec",
        "main.py",
        ".github/workflows/wevlo-build.yml"
      ];

      // Also include any root/code files in the repo up to 8 total files
      const extraTextFiles = blobs
        .map((b) => b.path)
        .filter((p) => isTextCodeFile(p) && !p.startsWith(".github/") && !p.includes("node_modules/"));

      const orderedCandidates = Array.from(new Set([...emptyFiles, ...priorityCandidates, ...extraTextFiles]));
      const toFetch = orderedCandidates
        .filter((p) => treePaths.includes(p) && !keySnippets.some((s) => s.path === p))
        .slice(0, 8);

      for (const p of toFetch) {
        try {
          const res = await ghApiDirect(`/repos/${st.selectedGhRepo}/contents/${p}?ref=${encodeURIComponent(branch)}`);
          const decoded = aiFromBase64(res.content || "");
          if (!decoded.trim() && !emptyFiles.includes(p)) emptyFiles.push(p);
          keySnippets.push({
            path: p,
            isEmpty: !decoded.trim(),
            content: decoded.slice(0, 9000)
          });
        } catch {}
      }
    }

    const ab = st.activeBuild;
    ctx.githubRepo = {
      fullName: st.selectedGhRepo,
      branch,
      framework: st.ghManualFw || "auto",
      activePath: st.ghIdeActivePath || "",
      emptyFiles,
      treePaths,
      files: keySnippets,
      buildStatus: ab
        ? {
            status: ab.status,
            errorSummary: ab.errorSummary || "",
            compilerErrors: (ab.compilerErrors || []).slice(0, 10),
            rawLogTail: (ab.rawLogText || "").slice(-3500)
          }
        : null
    };
  }

  return ctx;
}

function buildAiSystemPrompt(ctx) {
  const persona = AI_PERSONAS[aiState.settings.persona] || AI_PERSONAS.auto;
  const customMem = (aiState.settings.customMemory || "").trim();
  const targetInfo = JSON.stringify(ctx, null, 2);

  return `You are **Wevlo AI**, an expert full-stack software engineer, Android/Flutter/Web App builder, and personal assistant inside **Wevlo Studio**.

PERSONA: ${persona.instruction}
${customMem ? `USER MEMORY / PREFERENCES:\n${customMem}\n` : ""}
CURRENT DATE: ${new Date().toDateString()}

WORKSPACE CONTEXT (Inspect every file, emptyFiles, and buildStatus carefully!):
${targetInfo}

HOW TO ANSWER & APPLY CODE:
1. For general / daily-life questions: answer naturally in the user's language (Bengali, Banglish, or English). Do NOT output <wevlo_plan>.
2. For coding, fixing empty/broken files, adding features, or creating apps:
   - First give a short, helpful explanation in the user's language.
   - Then output a **<wevlo_plan>** block using raw **<wevlo_file path="...">** tags (NO JSON escaping needed — write raw code directly inside <wevlo_file>!).

PLAN TAG FORMAT (Place at the end of your response):
<wevlo_plan target="github" summary="Short summary">
<wevlo_file path="script.js">
// Write FULL COMPLETE CODE directly here (no escaping, no placeholders!)
</wevlo_file>
<wevlo_open path="script.js" />
</wevlo_plan>

AVAILABLE TAGS INSIDE <wevlo_plan target="github|local" summary="...">:
- <wevlo_file path="relative/path/to/file.ext">FULL COMPLETE FILE CONTENT</wevlo_file>
- <wevlo_new_web name="App Name" type="multifile"> (Put <wevlo_file path="index.html">...</wevlo_file> etc. inside <wevlo_plan> with target="new_local")
- <wevlo_new_github repo="my-app" framework="java|kotlin|flutter|capacitor|python" appName="My App" packageName="com.wevlo.myapp"> (Put <wevlo_file> tags inside <wevlo_plan> with target="new_github")
- <wevlo_delete path="path/to/file" />
- <wevlo_open path="path/to/file" />
- <wevlo_build /> (Only if the user explicitly asks to build/compile APK)

CRITICAL RULES:
- ALWAYS write the **ENTIRE, COMPLETE, 100% WORKING CODE** inside every <wevlo_file> tag! NEVER cut off early, NEVER write "// rest of code here", NEVER leave functions empty.
- If a file in "emptyFiles" is empty (like script.js, styles.css, app.js, or index.html), inspect the other files (e.g. index.html / DOM IDs / onclick handlers) in WORKSPACE CONTEXT and write the exact complete code needed so the website/app works 100%!
- Use target="github" when fixing or updating files in ctx.githubRepo.
- Use target="local" when updating files in ctx.localProject, or target="new_local" when creating a brand-new standalone web app.`;
}

// ======================================================
// Real-Time SSE Streaming Caller + Auto-Continue
// ======================================================
function buildMessageContentForApi(msg, provider) {
  const txtParts = [msg.rawContent || msg.content || ""];
  const textAttachments = (msg.attachments || []).filter((a) => !a.isImage && a.text);
  for (const ta of textAttachments) {
    txtParts.push(`\n\n--- Attached File: ${ta.name} ---\n${ta.text.slice(0, 12000)}`);
  }
  const combinedText = txtParts.join("");
  const imgAttachments = (msg.attachments || []).filter((a) => a.isImage && (a.base64 || a.dataUrl));

  if (provider === "gemini") {
    const parts = [{ text: combinedText }];
    for (const img of imgAttachments) {
      const b64 = img.base64 || (img.dataUrl ? img.dataUrl.split(",")[1] : "");
      if (b64) {
        parts.push({ inlineData: { mimeType: img.mimeType || "image/jpeg", data: b64 } });
      }
    }
    return parts;
  }

  if (imgAttachments.length > 0) {
    const arr = [{ type: "text", text: combinedText }];
    for (const img of imgAttachments) {
      if (img.dataUrl) {
        arr.push({ type: "image_url", image_url: { url: img.dataUrl } });
      }
    }
    return arr;
  }
  return combinedText;
}

async function callAiSingleTurn(historyMessages, systemPrompt, onChunk, abortSignal) {
  const provider = aiState.settings.provider || "gemini";
  const apiKey = (aiState.settings.keys[provider] || "").trim();
  const model = (aiState.settings.models[provider] || AI_PROVIDERS[provider].defaultModel).trim();
  const useStream = aiState.settings.streamEnabled !== false;

  if (!apiKey) {
    throw new Error(`Missing API Key for ${AI_PROVIDERS[provider].name}. Tap ⚙ to add it.`);
  }

  let fullText = "";
  let finishReason = "";

  if (provider === "gemini") {
    const contents = historyMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: buildMessageContentForApi(m, "gemini")
    }));

    const endpoint = useStream
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const res = await fetch(endpoint, {
      method: "POST",
      signal: abortSignal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.35 }
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error?.message || `Gemini Error (${res.status})`);
    }

    if (!useStream || !res.body) {
      const data = await res.json();
      fullText = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
      finishReason = data.candidates?.[0]?.finishReason || "";
      onChunk?.(fullText);
      return { text: fullText, finishReason };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const jsonStr = trimmed.slice(5).trim();
        if (!jsonStr || jsonStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const cand = parsed.candidates?.[0];
          if (cand?.finishReason) finishReason = cand.finishReason;
          const chunkTxt = (cand?.content?.parts || []).map((p) => p.text || "").join("");
          if (chunkTxt) {
            fullText += chunkTxt;
            onChunk?.(fullText);
          }
        } catch {}
      }
    }
    return { text: fullText, finishReason };
  }

  // OpenAI & Groq
  const url =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";

  const messages = [
    { role: "system", content: systemPrompt },
    ...historyMessages.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: buildMessageContentForApi(m, provider)
    }))
  ];

  const payload = { model, messages, stream: useStream };
  if (provider === "groq") payload.temperature = 0.35;

  const res = await fetch(url, {
    method: "POST",
    signal: abortSignal,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error?.message || `${AI_PROVIDERS[provider].name} Error (${res.status})`);
  }

  if (!useStream || !res.body) {
    const data = await res.json();
    fullText = data.choices?.[0]?.message?.content || "";
    finishReason = data.choices?.[0]?.finish_reason || "";
    onChunk?.(fullText);
    return { text: fullText, finishReason };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === "[DONE]") continue;
      try {
        const parsed = JSON.parse(jsonStr);
        const choice = parsed.choices?.[0];
        if (choice?.finish_reason) finishReason = choice.finish_reason;
        const delta = choice?.delta?.content || "";
        if (delta) {
          fullText += delta;
          onChunk?.(fullText);
        }
      } catch {}
    }
  }
  return { text: fullText, finishReason };
}

async function callAiModelStream(historyMessages, systemPrompt, onChunk, abortSignal) {
  let combined = "";
  let msgs = [...historyMessages];

  for (let pass = 0; pass < 3; pass++) {
    const { text, finishReason } = await callAiSingleTurn(
      msgs,
      systemPrompt,
      (partial) => onChunk?.(combined + partial),
      abortSignal
    );
    combined += text;

    const cutOff =
      finishReason === "MAX_TOKENS" ||
      finishReason === "length" ||
      (/<wevlo_plan\b/i.test(combined) && !/<\/wevlo_plan>/i.test(combined));

    if (!cutOff || pass >= 2) break;

    // Auto-continue seamlessly if output was truncated!
    msgs = [
      ...msgs,
      { role: "assistant", content: combined },
      { role: "user", content: "Continue outputting the exact remaining code and closing tags from where you stopped without repeating anything." }
    ];
  }
  return combined;
}

// ======================================================
// Bulletproof Action Parser (<wevlo_plan> + <wevlo_file> + JSON fallback)
// ======================================================
function getAttrVal(attrStr, key) {
  const m = attrStr.match(new RegExp(`${key}\\s*=\\s*["']([^"']*)["']`, "i"));
  return m ? m[1] : "";
}

function getVisibleStreamingText(raw = "") {
  const planIdx = raw.search(/<wevlo_plan\b/i);
  const actIdx = raw.search(/<wevlo_actions\b/i);
  const cut = planIdx !== -1 ? planIdx : actIdx;
  if (cut === -1) return { visible: raw, filesDetected: [], buildingActions: false };

  const block = raw.slice(cut);
  const filesDetected = [];
  const fRe = /<wevlo_file\b([^>]*)>/gi;
  let fm;
  while ((fm = fRe.exec(block)) !== null) {
    const p = getAttrVal(fm[1], "path");
    if (p) filesDetected.push(p);
  }
  return {
    visible: raw.slice(0, cut).trim(),
    filesDetected,
    buildingActions: true
  };
}

function parseAiAgentResponse(rawText) {
  // 1. Primary: <wevlo_plan> ... <wevlo_file path="..."> ... </wevlo_file> ... </wevlo_plan>
  const planOpenMatch = rawText.match(/<wevlo_plan\b([^>]*)>/i);
  if (planOpenMatch) {
    const startIdx = planOpenMatch.index;
    const closeIdx = rawText.search(/<\/wevlo_plan>/i);
    const inner = closeIdx !== -1
      ? rawText.slice(startIdx + planOpenMatch[0].length, closeIdx)
      : rawText.slice(startIdx + planOpenMatch[0].length);
    const cleanText = rawText.slice(0, startIdx).trim();

    const attrs = planOpenMatch[1] || "";
    let target = getAttrVal(attrs, "target") || "";
    const summary = getAttrVal(attrs, "summary") || "Updated files";
    const actions = [];

    const newWebMatch = inner.match(/<wevlo_new_web\b([^>]*)\/?>/i);
    const newGhMatch = inner.match(/<wevlo_new_github\b([^>]*)\/?>/i);

    const parsedFiles = [];
    const fileRe = /<wevlo_file\b([^>]*)>([\s\S]*?)<\/wevlo_file>/gi;
    let m;
    while ((m = fileRe.exec(inner)) !== null) {
      const fPath = getAttrVal(m[1], "path");
      let fContent = m[2] || "";
      // Trim only the single leading/trailing newline added by XML formatting
      fContent = fContent.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
      if (fPath) parsedFiles.push({ path: fPath, name: fPath, content: fContent });
    }

    if (newWebMatch || target === "new_local") {
      const na = newWebMatch?.[1] || "";
      actions.push({
        type: "create_web_project",
        name: getAttrVal(na, "name") || "AI Web App",
        projectType: getAttrVal(na, "type") || (parsedFiles.length > 1 ? "multifile" : "html"),
        files: parsedFiles
      });
    } else if (newGhMatch || target === "new_github") {
      const ga = newGhMatch?.[1] || "";
      actions.push({
        type: "create_github_repo",
        repoName: getAttrVal(ga, "repo") || "wevlo-ai-app",
        framework: getAttrVal(ga, "framework") || "java",
        appName: getAttrVal(ga, "appName") || getAttrVal(ga, "repo") || "Wevlo App",
        packageName: getAttrVal(ga, "packageName") || "",
        files: parsedFiles
      });
    } else {
      for (const f of parsedFiles) {
        actions.push({ type: "upsert_file", path: f.path, content: f.content });
      }
    }

    const delRe = /<wevlo_delete\b([^>]*)\/?>/gi;
    while ((m = delRe.exec(inner)) !== null) {
      const dp = getAttrVal(m[1], "path");
      if (dp) actions.push({ type: "delete_file", path: dp });
    }

    const openRe = /<wevlo_open\b([^>]*)\/?>/gi;
    while ((m = openRe.exec(inner)) !== null) {
      const op = getAttrVal(m[1], "path");
      if (op) actions.push({ type: "open_file", path: op });
    }

    if (/<wevlo_build\b/i.test(inner)) {
      actions.push({ type: "trigger_build" });
    }

    if (actions.length > 0) {
      return {
        cleanText: cleanText || summary,
        plan: { target, summary, actions }
      };
    }
  }

  // 2. Fallback: Legacy <wevlo_actions> JSON
  const tagMatch = rawText.match(/<wevlo_actions>([\s\S]*?)<\/wevlo_actions>/i);
  if (tagMatch) {
    const cleanText = rawText.replace(tagMatch[0], "").trim();
    let jsonStr = tagMatch[1].trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    try {
      const plan = JSON.parse(jsonStr);
      if (plan && Array.isArray(plan.actions)) {
        return { cleanText: cleanText || plan.summary || "কাজটি সম্পন্ন হয়েছে!", plan };
      }
    } catch (e) {
      console.warn("Legacy JSON parse failed:", e);
    }
  }

  return { cleanText: rawText.trim(), plan: null };
}
// === END OF PART 1 OF 3 ===
// === START OF FILE: wevlo-ai-agent.js (v3 FULL WORKING) — PART 2 OF 3 ===

async function ghPutAiFile(repoFull, path, contentStr, commitMsg, branch) {
  const cleanPath = (path || "").replace(/^\/+/, "");
  let sha;
  try {
    sha = (await ghApiDirect(`/repos/${repoFull}/contents/${cleanPath}?ref=${encodeURIComponent(branch)}`)).sha;
  } catch {}
  return ghApiDirect(`/repos/${repoFull}/contents/${cleanPath}`, {
    method: "PUT",
    body: JSON.stringify({
      message: commitMsg || `Wevlo AI: Update ${cleanPath}`,
      content: aiToBase64(contentStr),
      branch,
      ...(sha ? { sha } : {})
    })
  });
}

function syncLocalProjectFields(proj) {
  if (!proj || !Array.isArray(proj.files)) return;
  const htmlF = proj.files.find((f) => f.name === "index.html") || proj.files.find((f) => f.name.endsWith(".html"));
  const cssF = proj.files.find((f) => f.name.endsWith(".css"));
  const jsF = proj.files.find((f) => f.name.endsWith(".js"));
  if (htmlF) proj.html = htmlF.content;
  if (cssF) proj.css = cssF.content;
  if (jsF) proj.js = jsF.content;
}

function persistLocalProjectsFromAi() {
  const st = window.state;
  if (!st) return;
  localStorage.setItem("wevlo_projects", JSON.stringify(st.projects || []));
  if (st.activeProjectId) localStorage.setItem("wevlo_active_project", st.activeProjectId);
}

// ======================================================
// Auto-Apply Action Executor + Safe Undo Snapshot
// ======================================================
async function executeAiPlan(plan) {
  const st = window.state || {};
  const appliedLog = [];
  const snapshot = {
    id: "snap_" + Date.now(),
    time: new Date().toLocaleTimeString(),
    target: plan.target || "local",
    localBackup: null,
    ghBackups: []
  };

  let activeLocalProj = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0] || null;

  let target = plan.target;
  if (!target) {
    target =
      st.selectedGhRepo && st.githubToken && (st.ghIdeOpen || st.route === "#/github-build" || !activeLocalProj)
        ? "github"
        : "local";
  }

  let lastOpenedLocalFile = "";
  let lastOpenedGhFile = "";
  let shouldTriggerBuild = false;
  let previewProjectId = null;

  for (const act of plan.actions || []) {
    if (act.type === "create_web_project") {
      const name = (act.name || "AI Web App").trim();
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "") || "aiapp";
      const prefix = (st.profile?.pkgPrefix || "com.wevlo").toLowerCase().replace(/[^a-z0-9.]/g, "") || "com.wevlo";
      const files =
        Array.isArray(act.files) && act.files.length
          ? act.files.map((f) => ({
              name: f.name || f.path || "index.html",
              lang: (f.name || f.path || "html").split(".").pop().toUpperCase(),
              content: f.content || ""
            }))
          : [{ name: "index.html", lang: "HTML", content: act.content || "<h1>Hello</h1>" }];

      const newProj = {
        id: "proj_" + Date.now() + "_" + Math.floor(Math.random() * 999),
        name,
        type: act.projectType || (files.length > 1 ? "multifile" : "html"),
        url: "https://example.com",
        pkgName: `${prefix}.${slug}`,
        versionName: "1.0.0",
        versionCode: 1,
        files,
        html: "",
        css: "",
        js: "",
        updatedAt: new Date().toLocaleDateString()
      };
      syncLocalProjectFields(newProj);
      if (!st.projects) st.projects = [];
      st.projects.unshift(newProj);
      st.activeProjectId = newProj.id;
      st.edActiveFile = files[0].name;
      activeLocalProj = newProj;
      previewProjectId = newProj.id;
      target = "local";
      persistLocalProjectsFromAi();
      appliedLog.push(`🆕 Created web app "${name}" (${files.length} files)`);
    } else if (act.type === "create_github_repo") {
      if (!st.githubToken) {
        appliedLog.push("⚠ GitHub not connected — could not create GitHub repo.");
        continue;
      }
      const { generateWorkflowYaml, buildFrameworkStarter, sanitizePackageName } = await import("./gradle-analyzer.js");
      const rawName = (act.repoName || act.appName || "wevlo-ai-app").trim();
      const repoName =
        rawName.replace(/\s+/g, "-").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^-+|-+$/g, "") || "wevlo-ai-app";
      const fw = act.framework || "java";
      const appName = act.appName || rawName;
      const pkgName = sanitizePackageName(
        act.packageName,
        `com.wevlo.${repoName.toLowerCase().replace(/[^a-z0-9]/g, "") || "app"}`
      );

      aiState.statusText = `Creating GitHub repo "${repoName}"...`;
      refreshAiUiOnly();

      const r = await ghApiDirect("/user/repos", {
        method: "POST",
        body: JSON.stringify({ name: repoName, private: act.private !== false, auto_init: true })
      });
      await new Promise((res) => setTimeout(res, 800));
      const branch = r.default_branch || "main";

      const starterMap = buildFrameworkStarter(fw, { appName, packageName: pkgName, versionName: "1.0.0", versionCode: 1 });
      for (const f of act.files || []) {
        if (f.path && f.content !== undefined) {
          starterMap[f.path.replace(/^\/+/, "")] = f.content;
        }
      }

      const entries = Object.entries(starterMap);
      for (let i = 0; i < entries.length; i++) {
        const [p, c] = entries[i];
        aiState.statusText = `Pushing ${p} (${i + 1}/${entries.length})...`;
        refreshAiUiOnly();
        await ghPutAiFile(r.full_name, p, c, `AI init ${p}`, branch);
      }
      await ghPutAiFile(
        r.full_name,
        ".github/workflows/wevlo-build.yml",
        generateWorkflowYaml(branch, "assembleDebug", "1.0.0", false, fw, pkgName),
        `Add ${fw} workflow`,
        branch
      );

      st.selectedGhRepo = r.full_name;
      st.ghBranch = branch;
      st.ghManualFw = fw;
      st._loadedIdeRepo = r.full_name;
      target = "github";
      if (window.loadGithubRepos) await window.loadGithubRepos();
      if (window.openGhVsCodeIde) await window.openGhVsCodeIde(r.full_name, branch);
      appliedLog.push(`🚀 Created GitHub ${fw.toUpperCase()} repo "${r.full_name}" (${entries.length} files)`);
    } else if (act.type === "upsert_file") {
      const filePath = (act.path || act.name || "").replace(/^\/+/, "");
      const content = act.content ?? "";
      if (!filePath) continue;

      if (target === "github" && st.selectedGhRepo && st.githubToken) {
        const repoFull = st.selectedGhRepo;
        const branch = st.ghBranch || "main";
        const draftK = `${repoFull}::${filePath}`;

        let prevContent =
          st.ghDrafts?.[draftK] !== undefined
            ? st.ghDrafts[draftK]
            : st.ghIdeActivePath === filePath
            ? st.ghIdeContent
            : st.ghOriginalMap?.[draftK];

        if (prevContent === undefined) {
          try {
            const oldRes = await ghApiDirect(`/repos/${repoFull}/contents/${filePath}?ref=${encodeURIComponent(branch)}`);
            prevContent = aiFromBase64(oldRes.content || "");
          } catch {
            prevContent = null;
          }
        }

        if (!st.ghDrafts) st.ghDrafts = {};
        if (!st.ghDirtyMap) st.ghDirtyMap = {};
        if (!st.ghOriginalMap) st.ghOriginalMap = {};
        if (!st.ghTreeFiles) st.ghTreeFiles = [];

        const treeItem = st.ghTreeFiles.find((f) => f.path === filePath);
        if (treeItem) {
          treeItem.size = content.length;
        } else {
          st.ghTreeFiles.push({ path: filePath, sha: "ai-new", size: content.length });
        }

        const parts = filePath.split("/");
        if (!st.ghExpandedFolders) st.ghExpandedFolders = {};
        for (let d = 1; d < parts.length; d++) {
          st.ghExpandedFolders[parts.slice(0, d).join("/")] = true;
        }

        if (aiState.settings.autoCommitGithub) {
          aiState.statusText = `Pushing ${filePath} to GitHub...`;
          refreshAiUiOnly();
          const res = await ghPutAiFile(repoFull, filePath, content, `Wevlo AI: Update ${filePath}`, branch);
          delete st.ghDrafts[draftK];
          delete st.ghDirtyMap[draftK];
          st.ghOriginalMap[draftK] = content;
          if (st.ghIdeActivePath === filePath) {
            st.ghIdeFileSha = res.content?.sha;
            st.ghIdeContent = content;
            st.ghLastSavedContent = content;
            st.ghIdeDirty = false;
          }
          snapshot.ghBackups.push({ repoFull, branch, path: filePath, prevContent, committed: true });
          appliedLog.push(`☁ Updated & pushed "${filePath}" to GitHub (${content.split("\n").length} lines)`);
        } else {
          st.ghDrafts[draftK] = content;
          st.ghDirtyMap[draftK] = true;
          if (st.ghIdeActivePath === filePath) {
            st.ghIdeContent = content;
            st.ghIdeDirty = true;
          }
          snapshot.ghBackups.push({ repoFull, branch, path: filePath, prevContent, committed: false });
          appliedLog.push(`✏ Updated "${filePath}" in IDE draft (${content.split("\n").length} lines)`);
        }
        lastOpenedGhFile = filePath;
      } else {
        if (!activeLocalProj) {
          const newProj = {
            id: "proj_" + Date.now(),
            name: "AI Project",
            type: "multifile",
            pkgName: "com.wevlo.aiproject",
            versionName: "1.0.0",
            versionCode: 1,
            files: [],
            html: "",
            css: "",
            js: "",
            updatedAt: new Date().toLocaleDateString()
          };
          if (!st.projects) st.projects = [];
          st.projects.unshift(newProj);
          st.activeProjectId = newProj.id;
          activeLocalProj = newProj;
        }
        if (!snapshot.localBackup) {
          snapshot.localBackup = {
            projectId: activeLocalProj.id,
            files: JSON.parse(JSON.stringify(activeLocalProj.files || [])),
            html: activeLocalProj.html || "",
            css: activeLocalProj.css || "",
            js: activeLocalProj.js || ""
          };
        }
        if (!Array.isArray(activeLocalProj.files) || activeLocalProj.files.length === 0) {
          activeLocalProj.files = [
            { name: "index.html", lang: "HTML", content: activeLocalProj.html || "" },
            { name: "styles.css", lang: "CSS", content: activeLocalProj.css || "" },
            { name: "script.js", lang: "JS", content: activeLocalProj.js || "" }
          ];
        }
        const existing = activeLocalProj.files.find((f) => f.name === filePath);
        if (existing) existing.content = content;
        else activeLocalProj.files.push({ name: filePath, lang: filePath.split(".").pop().toUpperCase(), content });
        activeLocalProj.updatedAt = new Date().toLocaleDateString();
        syncLocalProjectFields(activeLocalProj);
        persistLocalProjectsFromAi();
        previewProjectId = activeLocalProj.id;
        lastOpenedLocalFile = filePath;
        appliedLog.push(`✅ Updated local file "${filePath}" (${content.split("\n").length} lines)`);
      }
    } else if (act.type === "delete_file") {
      const filePath = (act.path || "").replace(/^\/+/, "");
      if (!filePath) continue;
      if (target === "github" && st.selectedGhRepo && st.githubToken) {
        const branch = st.ghBranch || "main";
        try {
          const fData = await ghApiDirect(`/repos/${st.selectedGhRepo}/contents/${filePath}?ref=${encodeURIComponent(branch)}`);
          await ghApiDirect(`/repos/${st.selectedGhRepo}/contents/${filePath}`, {
            method: "DELETE",
            body: JSON.stringify({ message: `Wevlo AI: Delete ${filePath}`, sha: fData.sha, branch })
          });
          st.ghTreeFiles = (st.ghTreeFiles || []).filter((f) => f.path !== filePath);
          st.ghOpenTabs = (st.ghOpenTabs || []).filter((t) => t !== filePath);
          appliedLog.push(`🗑 Deleted "${filePath}" from GitHub`);
        } catch (err) {
          appliedLog.push(`⚠ Could not delete "${filePath}": ${err.message}`);
        }
      } else if (activeLocalProj && Array.isArray(activeLocalProj.files) && activeLocalProj.files.length > 1) {
        if (!snapshot.localBackup) {
          snapshot.localBackup = {
            projectId: activeLocalProj.id,
            files: JSON.parse(JSON.stringify(activeLocalProj.files)),
            html: activeLocalProj.html || "",
            css: activeLocalProj.css || "",
            js: activeLocalProj.js || ""
          };
        }
        activeLocalProj.files = activeLocalProj.files.filter((f) => f.name !== filePath);
        syncLocalProjectFields(activeLocalProj);
        persistLocalProjectsFromAi();
        appliedLog.push(`🗑 Deleted local file "${filePath}"`);
      }
    } else if (act.type === "open_file") {
      const fp = (act.path || "").replace(/^\/+/, "");
      if (target === "github") lastOpenedGhFile = fp;
      else lastOpenedLocalFile = fp;
    } else if (act.type === "trigger_build") {
      shouldTriggerBuild = true;
    }
  }

  if (lastOpenedLocalFile && activeLocalProj) {
    st.edActiveFile = lastOpenedLocalFile;
    if (window.__wevloCM && window.__wevloCMHostId === "proCmHost" && window.__wevloCMPath === lastOpenedLocalFile) {
      const f = activeLocalProj.files.find((x) => x.name === lastOpenedLocalFile);
      if (f) window.__wevloCM.setValue(f.content || "");
    }
  }
  if (lastOpenedGhFile && st.selectedGhRepo) {
    if (!st.ghOpenTabs) st.ghOpenTabs = [];
    if (!st.ghOpenTabs.includes(lastOpenedGhFile)) st.ghOpenTabs.push(lastOpenedGhFile);
    st.ghIdeActivePath = lastOpenedGhFile;
    const draftK = `${st.selectedGhRepo}::${lastOpenedGhFile}`;
    const newVal = st.ghDrafts?.[draftK] !== undefined ? st.ghDrafts[draftK] : st.ghOriginalMap?.[draftK];
    if (newVal !== undefined) st.ghIdeContent = newVal;
    if (window.__wevloCM && window.__wevloCMHostId === "ghCmHost" && window.__wevloCMPath === lastOpenedGhFile) {
      window.__wevloCM.setValue(st.ghIdeContent || "");
    }
  }

  if (snapshot.localBackup || snapshot.ghBackups.length > 0) {
    aiState.snapshots.push(snapshot);
    saveAiSnapshots();
  }

  if (window.render) window.render();

  if (shouldTriggerBuild && st.ghIdeOpen && window.startPersistentIdeBuild) {
    appliedLog.push("🚀 Triggered Cloud APK Build...");
    setTimeout(() => window.startPersistentIdeBuild(), 400);
  }

  return {
    appliedLog,
    snapshotId: snapshot.localBackup || snapshot.ghBackups.length > 0 ? snapshot.id : null,
    previewProjectId
  };
}

// Fallback: Apply any markdown code block directly to active file or prompt path
window.applyChatCodeBlockToFile = async (btnEl) => {
  const code = btnEl?.closest(".wevlo-code-wrap")?.querySelector("code")?.innerText || "";
  if (!code) return;
  const st = window.state || {};
  const isGh = st.selectedGhRepo && st.githubToken && (st.ghIdeOpen || st.route === "#/github-build" || !st.projects?.length);
  const defaultPath = isGh
    ? st.ghIdeActivePath || "script.js"
    : st.edActiveFile || "index.html";
  const path = prompt("Which file path should receive this code?", defaultPath)?.trim();
  if (!path) return;

  try {
    aiState.busy = true;
    aiState.statusText = `Applying code to ${path}...`;
    refreshAiUiOnly();
    await executeAiPlan({
      target: isGh ? "github" : "local",
      summary: `Applied code to ${path}`,
      actions: [
        { type: "upsert_file", path, content: code },
        { type: "open_file", path }
      ]
    });
    window.showToast?.(`✔ Applied code to ${path}!`, "success");
  } catch (e) {
    window.showToast?.("Apply failed: " + e.message, "error");
  } finally {
    aiState.busy = false;
    aiState.statusText = "";
    refreshAiUiOnly();
  }
};

// ======================================================
// Multi-Thread Conversation Management
// ======================================================
window.createNewAiThread = () => {
  const newT = {
    id: "chat_" + Date.now(),
    title: "New Conversation",
    pinned: false,
    updatedAt: new Date().toLocaleTimeString(),
    messages: []
  };
  aiState.threads.unshift(newT);
  aiState.activeThreadId = newT.id;
  aiState.historyOpen = false;
  aiState.editingMsgIdx = null;
  saveAiThreads();
  refreshAiUiOnly();
};

window.switchAiThread = (id) => {
  if (!aiState.threads.some((t) => t.id === id)) return;
  aiState.activeThreadId = id;
  aiState.historyOpen = false;
  aiState.editingMsgIdx = null;
  saveAiThreads();
  refreshAiUiOnly();
};

window.deleteAiThread = (id) => {
  aiState.threads = aiState.threads.filter((t) => t.id !== id);
  if (aiState.threads.length === 0) {
    aiState.threads.push({
      id: "chat_" + Date.now(),
      title: "New Conversation",
      pinned: false,
      updatedAt: new Date().toLocaleTimeString(),
      messages: []
    });
  }
  if (aiState.activeThreadId === id) {
    aiState.activeThreadId = aiState.threads[0].id;
  }
  saveAiThreads();
  refreshAiUiOnly();
};

window.togglePinAiThread = (id) => {
  const t = aiState.threads.find((x) => x.id === id);
  if (!t) return;
  t.pinned = !t.pinned;
  aiState.threads.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  saveAiThreads();
  refreshAiUiOnly();
};

window.renameAiThread = (id) => {
  const t = aiState.threads.find((x) => x.id === id);
  if (!t) return;
  const next = prompt("Rename chat:", t.title)?.trim();
  if (!next) return;
  t.title = next;
  saveAiThreads();
  refreshAiUiOnly();
};

window.exportAiThreadMarkdown = (id) => {
  const t = aiState.threads.find((x) => x.id === id) || getActiveThread();
  const md = [
    `# ${t.title}`,
    `Exported from Wevlo AI Studio`,
    "",
    ...t.messages.map((m) => `### ${m.role === "user" ? "You" : "Wevlo AI"} (${m.time || ""})\n${m.content}\n`)
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `${(t.title || "wevlo-chat").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
  a.click();
  window.showToast?.("✔ Exported chat as Markdown!", "success");
};

// ======================================================
// Multimodal Image & File Attachments
// ======================================================
function compressImageToDataUrl(file, maxSide = 1280) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: reader.result, mimeType: file.type || "image/jpeg" });
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        const dataUrl = c.toDataURL("image/jpeg", 0.84);
        resolve({ dataUrl, mimeType: "image/jpeg" });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

window.handleAiFileAttach = async (e) => {
  const files = Array.from(e.target.files || []);
  e.target.value = "";
  if (!files.length) return;

  for (const f of files.slice(0, 4)) {
    if (f.type.startsWith("image/")) {
      try {
        const { dataUrl, mimeType } = await compressImageToDataUrl(f);
        aiState.pendingAttachments.push({
          name: f.name,
          isImage: true,
          mimeType,
          dataUrl,
          base64: dataUrl.split(",")[1] || ""
        });
      } catch {}
    } else if (f.size <= 512 * 1024) {
      const txt = await f.text();
      aiState.pendingAttachments.push({
        name: f.name,
        isImage: false,
        text: txt
      });
    } else {
      window.showToast?.(`${f.name} is too large (max 512KB for text files).`, "error");
    }
  }
  refreshAiUiOnly();
};

window.removePendingAttachment = (idx) => {
  aiState.pendingAttachments.splice(idx, 1);
  refreshAiUiOnly();
};

// ======================================================
// Voice Input (Speech-to-Text) & Read Aloud (TTS)
// ======================================================
let voiceRec = null;
window.toggleAiVoiceInput = () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return window.showToast?.("Voice input is not supported in this browser.", "error");

  if (aiState.listening && voiceRec) {
    voiceRec.stop();
    aiState.listening = false;
    refreshAiUiOnly();
    return;
  }

  voiceRec = new SR();
  voiceRec.lang = aiState.settings.speechLang || "bn-BD";
  voiceRec.interimResults = true;
  voiceRec.continuous = false;

  const baseDraft = aiState.inputDraft || "";
  voiceRec.onstart = () => {
    aiState.listening = true;
    refreshAiUiOnly();
  };
  voiceRec.onresult = (ev) => {
    let transcript = "";
    for (let i = 0; i < ev.results.length; i++) {
      transcript += ev.results[i][0].transcript;
    }
    const combined = (baseDraft ? baseDraft + " " : "") + transcript.trim();
    aiState.inputDraft = combined;
    const inp = document.getElementById("wevloAiInput") || document.getElementById("wevloAiPageInput");
    if (inp) inp.value = combined;
  };
  voiceRec.onerror = () => {
    aiState.listening = false;
    refreshAiUiOnly();
  };
  voiceRec.onend = () => {
    aiState.listening = false;
    refreshAiUiOnly();
  };
  voiceRec.start();
};

window.toggleSpeakAiMsg = (msgId) => {
  if (!window.speechSynthesis) return window.showToast?.("Speech synthesis unavailable.", "error");
  if (aiState.speakingMsgId === msgId) {
    window.speechSynthesis.cancel();
    aiState.speakingMsgId = null;
    refreshAiUiOnly();
    return;
  }
  const thread = getActiveThread();
  const msg = thread.messages.find((m) => m.id === msgId);
  if (!msg) return;
  window.speechSynthesis.cancel();
  const clean = (msg.content || "").replace(/```[\s\S]*?```/g, " Code block omitted. ").replace(/[*_`#>]/g, "");
  const u = new SpeechSynthesisUtterance(clean.slice(0, 1500));
  u.lang = /[\u0980-\u09FF]/.test(clean) ? "bn-BD" : "en-US";
  u.onend = () => {
    aiState.speakingMsgId = null;
    refreshAiUiOnly();
  };
  aiState.speakingMsgId = msgId;
  refreshAiUiOnly();
  window.speechSynthesis.speak(u);
};

// ======================================================
// Undo (Including GitHub Push Revert), Manual Apply, Edit & Streaming
// ======================================================
window.revertAiSnapshot = async (snapshotId) => {
  const snap = aiState.snapshots.find((s) => s.id === snapshotId);
  if (!snap) return window.showToast?.("Undo snapshot no longer available.", "error");
  const st = window.state || {};

  if (snap.localBackup) {
    const proj = st.projects?.find((p) => p.id === snap.localBackup.projectId);
    if (proj) {
      proj.files = JSON.parse(JSON.stringify(snap.localBackup.files));
      proj.html = snap.localBackup.html;
      proj.css = snap.localBackup.css;
      proj.js = snap.localBackup.js;
      persistLocalProjectsFromAi();
    }
  }

  for (const gb of snap.ghBackups || []) {
    const k = `${gb.repoFull}::${gb.path}`;
    if (gb.committed && st.githubToken) {
      try {
        if (gb.prevContent === null) {
          const fData = await ghApiDirect(`/repos/${gb.repoFull}/contents/${gb.path}?ref=${encodeURIComponent(gb.branch || "main")}`);
          await ghApiDirect(`/repos/${gb.repoFull}/contents/${gb.path}`, {
            method: "DELETE",
            body: JSON.stringify({ message: `Wevlo AI Undo: Delete ${gb.path}`, sha: fData.sha, branch: gb.branch || "main" })
          });
        } else {
          await ghPutAiFile(gb.repoFull, gb.path, gb.prevContent, `Wevlo AI Undo: Restore ${gb.path}`, gb.branch || "main");
        }
      } catch {}
    }

    if (gb.prevContent === null) {
      delete st.ghDrafts?.[k];
      delete st.ghDirtyMap?.[k];
    } else if (gb.committed) {
      delete st.ghDrafts?.[k];
      delete st.ghDirtyMap?.[k];
      if (!st.ghOriginalMap) st.ghOriginalMap = {};
      st.ghOriginalMap[k] = gb.prevContent;
      if (st.ghIdeActivePath === gb.path) {
        st.ghIdeContent = gb.prevContent;
        st.ghLastSavedContent = gb.prevContent;
        st.ghIdeDirty = false;
      }
    } else {
      if (!st.ghDrafts) st.ghDrafts = {};
      if (!st.ghDirtyMap) st.ghDirtyMap = {};
      st.ghDrafts[k] = gb.prevContent;
      st.ghDirtyMap[k] = true;
      if (st.ghIdeActivePath === gb.path) {
        st.ghIdeContent = gb.prevContent;
        st.ghIdeDirty = true;
      }
    }
  }

  aiState.snapshots = aiState.snapshots.filter((s) => s.id !== snapshotId);
  saveAiSnapshots();
  if (window.render) window.render();
  refreshAiUiOnly();
  window.showToast?.("↩ Reverted AI changes!", "info");
};

window.applyAiPlanManually = async (msgIndex) => {
  const thread = getActiveThread();
  const msg = thread.messages[msgIndex];
  if (!msg?.plan || msg.applied) return;
  try {
    aiState.busy = true;
    aiState.statusText = "Applying changes...";
    refreshAiUiOnly();
    const { appliedLog, snapshotId, previewProjectId } = await executeAiPlan(msg.plan);
    msg.applied = true;
    msg.appliedLog = appliedLog;
    msg.snapshotId = snapshotId;
    msg.previewProjectId = previewProjectId;
    saveAiThreads();
    window.showToast?.("✔ AI changes applied!", "success");
  } catch (err) {
    window.showToast?.("Apply failed: " + err.message, "error");
  } finally {
    aiState.busy = false;
    aiState.statusText = "";
    refreshAiUiOnly();
  }
};

window.openAiCreatedPreview = (projId) => {
  const st = window.state;
  if (!st) return;
  if (projId) {
    st.activeProjectId = projId;
    persistLocalProjectsFromAi();
  }
  aiState.drawerOpen = false;
  refreshAiUiOnly();
  window.navigate?.("#/preview");
};

window.stopWevloAiStream = () => {
  if (aiState.abortCtrl) {
    aiState.abortCtrl.abort();
  }
};

window.startEditAiMessage = (msgIdx) => {
  const thread = getActiveThread();
  const m = thread.messages[msgIdx];
  if (!m || m.role !== "user") return;
  aiState.editingMsgIdx = msgIdx;
  aiState.inputDraft = m.content || "";
  refreshAiUiOnly();
  setTimeout(() => {
    const inp = document.getElementById("wevloAiInput") || document.getElementById("wevloAiPageInput");
    if (inp) {
      inp.value = aiState.inputDraft;
      inp.focus();
    }
  }, 50);
};

window.cancelEditAiMessage = () => {
  aiState.editingMsgIdx = null;
  aiState.inputDraft = "";
  refreshAiUiOnly();
};

window.regenerateAiMessage = async (msgIdx) => {
  if (aiState.busy) return;
  const thread = getActiveThread();
  thread.messages = thread.messages.slice(0, msgIdx);
  saveAiThreads();
  await runAiGenerationLoop(thread);
};

function updateStreamingBubbleDom(rawText) {
  const host = document.getElementById("wevloAiStreamBubble");
  if (!host) return;
  const { visible, filesDetected, buildingActions } = getVisibleStreamingText(rawText);
  const rendered =
    typeof formatAiMarkdownHtml === "function"
      ? formatAiMarkdownHtml(visible || "")
      : escapeAiHtml(visible || "");
  const fileBadges = filesDetected.length
    ? ` (${filesDetected.map((f) => escapeAiHtml(f)).join(", ")})`
    : "";

  host.innerHTML =
    (rendered || `<span class="text-muted">Analyzing &amp; writing...</span>`) +
    (buildingActions
      ? `<div class="mt-2.5 p-2.5 rounded-xl bg-violet-500/15 border border-violet-500/35 text-[11px] font-bold text-violet-600 dark:text-violet-300 flex items-center gap-2"><span class="spinner"></span><span>⚡ Writing full code${fileBadges}...</span></div>`
      : `<span class="inline-block w-2 h-3.5 bg-violet-500 ml-1 animate-pulse align-middle rounded-xs"></span>`);

  const scroller = document.getElementById("wevloAiScroll");
  if (scroller) scroller.scrollTop = scroller.scrollHeight;
}

async function runAiGenerationLoop(thread) {
  aiState.busy = true;
  aiState.streamingText = "";
  aiState.statusText = "Inspecting repo & project files...";
  aiState.abortCtrl = new AbortController();
  refreshAiUiOnly();

  try {
    const isCodeMode = aiState.settings.mode !== "chat";
    const ctx = isCodeMode
      ? await collectStudioContext(true)
      : { route: window.state?.route || "#/", mode: "daily_chat_only" };

    const systemPrompt = buildAiSystemPrompt(ctx);
    const recentHistory = thread.messages.slice(-12);

    aiState.statusText = `${AI_PROVIDERS[aiState.settings.provider]?.badge || "AI"} writing...`;
    refreshAiUiOnly();

    const rawReply = await callAiModelStream(
      recentHistory,
      systemPrompt,
      (accumulated) => {
        aiState.streamingText = accumulated;
        updateStreamingBubbleDom(accumulated);
      },
      aiState.abortCtrl.signal
    );

    const { cleanText, plan } = parseAiAgentResponse(rawReply);

    const assistantMsg = {
      id: "m_" + (Date.now() + 1),
      role: "assistant",
      content: cleanText,
      rawContent: rawReply,
      plan,
      applied: false,
      appliedLog: [],
      snapshotId: null,
      previewProjectId: null,
      time: new Date().toLocaleTimeString()
    };

    if (plan && aiState.settings.autoApply) {
      aiState.statusText = "Auto-applying & saving changes...";
      refreshAiUiOnly();
      const { appliedLog, snapshotId, previewProjectId } = await executeAiPlan(plan);
      assistantMsg.applied = true;
      assistantMsg.appliedLog = appliedLog;
      assistantMsg.snapshotId = snapshotId;
      assistantMsg.previewProjectId = previewProjectId;
      window.showToast?.(`✔ AI applied ${appliedLog.length} update(s)!`, "success");
    }

    thread.messages.push(assistantMsg);
    thread.updatedAt = new Date().toLocaleTimeString();
    saveAiThreads();
  } catch (err) {
    if (err.name === "AbortError") {
      if (aiState.streamingText.trim()) {
        const { visible } = getVisibleStreamingText(aiState.streamingText);
        thread.messages.push({
          id: "m_" + (Date.now() + 1),
          role: "assistant",
          content: (visible || aiState.streamingText) + "\n\n*(Stopped)*",
          rawContent: aiState.streamingText,
          time: new Date().toLocaleTimeString()
        });
        saveAiThreads();
      }
    } else {
      thread.messages.push({
        id: "m_" + (Date.now() + 1),
        role: "assistant",
        isError: true,
        content: `⚠ **Error:** ${err.message}`,
        time: new Date().toLocaleTimeString()
      });
      saveAiThreads();
    }
  } finally {
    aiState.busy = false;
    aiState.streamingText = "";
    aiState.statusText = "";
    aiState.abortCtrl = null;
    refreshAiUiOnly();
    const scroller = document.getElementById("wevloAiScroll");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }
}

window.sendWevloAiMessage = async (forcedPrompt = null) => {
  if (aiState.busy) return;
  const inp = document.getElementById("wevloAiInput") || document.getElementById("wevloAiPageInput");
  const text = (forcedPrompt !== null ? forcedPrompt : inp?.value || aiState.inputDraft || "").trim();
  if (!text && aiState.pendingAttachments.length === 0) return;

  if (inp && forcedPrompt === null) {
    inp.value = "";
    inp.style.height = "auto";
  }
  aiState.inputDraft = "";

  const thread = getActiveThread();
  const attachments = [...aiState.pendingAttachments];
  aiState.pendingAttachments = [];

  if (aiState.editingMsgIdx !== null) {
    const idx = aiState.editingMsgIdx;
    aiState.editingMsgIdx = null;
    thread.messages = thread.messages.slice(0, idx);
  }

  const userContent = text || "Please analyze the attached file(s)/image(s).";
  if (thread.messages.length === 0 || thread.title === "New Conversation") {
    thread.title = userContent.slice(0, 36) + (userContent.length > 36 ? "..." : "");
  }

  thread.messages.push({
    id: "m_" + Date.now(),
    role: "user",
    content: userContent,
    attachments,
    time: new Date().toLocaleTimeString()
  });
  thread.updatedAt = new Date().toLocaleTimeString();
  saveAiThreads();

  await runAiGenerationLoop(thread);
};

window.askAiToFixBuildError = async () => {
  const ab = window.state?.activeBuild;
  const errTxt = ab?.errorSummary || (ab?.compilerErrors || []).map((e) => `${e.file}:${e.line} ${e.message}`).join("; ");
  aiState.drawerOpen = true;
  refreshAiUiOnly();
  const prompt = errTxt
    ? `আমার GitHub APK Build ফেল করেছে। এই এররগুলো দেখো এবং ফাইল ঠিক করে দাও:\n${errTxt}`
    : `আমার বর্তমান প্রজেক্টে কোনো ফাইল খালি থাকলে বা সমস্যা থাকলে তা খুঁজে বের করে সম্পূর্ণ কোড লিখে ঠিক করে দাও।`;
  await window.sendWevloAiMessage(prompt);
};

window.askAiAboutSelection = async () => {
  const cm = window.__wevloCM;
  const sel = cm?.getSelection()?.trim();
  aiState.drawerOpen = true;
  refreshAiUiOnly();
  if (sel) {
    const promptVal = `এই কোডটি দেখো (প্রয়োজনে ঠিক বা উন্নত করো):\n\`\`\`\n${sel.slice(0, 2000)}\n\`\`\``;
    aiState.inputDraft = promptVal;
    const inp = document.getElementById("wevloAiInput");
    if (inp) {
      inp.value = promptVal;
      inp.focus();
    }
  }
};

window.clearWevloAiChat = () => {
  const thread = getActiveThread();
  thread.messages = [];
  thread.title = "New Conversation";
  saveAiThreads();
  refreshAiUiOnly();
  window.showToast?.("Current chat cleared!", "info");
};
// === END OF PART 2 OF 3 ===
// === START OF FILE: wevlo-ai-agent.js (v3 FULL WORKING) — PART 3 OF 3 ===

function formatAiMarkdownHtml(raw = "") {
  const escaped = escapeAiHtml(raw);
  const blocks = [];

  // 1. Extract fenced code blocks with Copy + 1-Tap Apply to File
  let text = escaped.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = blocks.length;
    blocks.push(
      `<div class="wevlo-code-wrap my-2.5 rounded-2xl overflow-hidden border border-slate-700/60 bg-[#141225] text-slate-100 shadow-sm">
        <div class="px-3 py-1.5 bg-[#1e1b38] flex items-center justify-between gap-2 text-[10px] font-bold text-purple-300">
          <span class="uppercase tracking-wider">${lang || "code"}</span>
          <div class="flex items-center gap-1.5">
            <button type="button" onclick="applyChatCodeBlockToFile(this)" class="px-2.5 py-0.5 rounded-lg bg-violet-600/80 hover:bg-violet-600 text-white">⚡ Apply</button>
            <button type="button" onclick="navigator.clipboard?.writeText(this.closest('.wevlo-code-wrap').querySelector('code').innerText); window.showToast?.('Copied!','success')" class="px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white">Copy</button>
          </div>
        </div>
        <pre class="p-3 text-[11px] font-mono overflow-x-auto leading-relaxed"><code>${code.replace(/\n$/, "")}</code></pre>
      </div>`
    );
    return `__WEVLO_CODE_BLOCK_${idx}__`;
  });

  // 2. Render Markdown tables, headings, blockquotes, lists line-by-line
  const lines = text.split("\n");
  const htmlLines = [];
  let inList = null;
  let inTable = false;

  const formatInline = (s) =>
    s
      .replace(/`([^`]+)`/g, `<code class="px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 font-mono text-[11px]">$1</code>`)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, `<a href="$2" target="_blank" rel="noopener" class="text-violet-600 dark:text-violet-300 underline font-bold">$1 ↗</a>`)
      .replace(/\*\*([^*]+)\*\*/g, `<b>$1</b>`)
      .replace(/\*([^*\n]+)\*/g, `<em>$1</em>`);

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    const trimmed = ln.trim();

    if (/^__WEVLO_CODE_BLOCK_\d+__$/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      if (inTable) { htmlLines.push("</tbody></table></div>"); inTable = false; }
      htmlLines.push(trimmed);
      continue;
    }

    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      if (/^\|[\s:-]+\|$/.test(trimmed.replace(/\|/g, "|").replace(/[^|:\-\s]/g, ""))) {
        continue;
      }
      const cells = trimmed.slice(1, -1).split("|").map((c) => c.trim());
      if (!inTable) {
        inTable = true;
        htmlLines.push(`<div class="my-2 overflow-x-auto rounded-xl border border-soft"><table class="w-full text-[11px] text-left"><thead><tr class="bg-violet-500/10 font-bold">${cells.map((c) => `<th class="px-2.5 py-1.5 border-b border-soft">${formatInline(c)}</th>`).join("")}</tr></thead><tbody>`);
      } else {
        htmlLines.push(`<tr class="border-b border-soft last:border-none">${cells.map((c) => `<td class="px-2.5 py-1.5">${formatInline(c)}</td>`).join("")}</tr>`);
      }
      continue;
    } else if (inTable) {
      htmlLines.push("</tbody></table></div>");
      inTable = false;
    }

    if (/^###\s+/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      htmlLines.push(`<h4 class="font-extrabold text-xs sm:text-sm mt-2 mb-1 text-violet-700 dark:text-violet-300">${formatInline(trimmed.slice(4))}</h4>`);
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      htmlLines.push(`<h3 class="font-extrabold text-sm mt-2.5 mb-1">${formatInline(trimmed.slice(3))}</h3>`);
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      htmlLines.push(`<h2 class="font-extrabold text-base mt-2.5 mb-1">${formatInline(trimmed.slice(2))}</h2>`);
      continue;
    }

    if (/^&gt;\s?/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      htmlLines.push(`<blockquote class="border-l-2 border-violet-500 pl-3 py-0.5 my-1 text-muted italic">${formatInline(trimmed.replace(/^&gt;\s?/, ""))}</blockquote>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      if (inList) { htmlLines.push(inList === "ul" ? "</ul>" : "</ol>"); inList = null; }
      htmlLines.push(`<hr class="border-soft my-2" />`);
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      if (inList !== "ul") {
        if (inList) htmlLines.push("</ol>");
        htmlLines.push(`<ul class="list-disc pl-4 space-y-1 my-1">`);
        inList = "ul";
      }
      htmlLines.push(`<li>${formatInline(trimmed.replace(/^[-*•]\s+/, ""))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (inList !== "ol") {
        if (inList) htmlLines.push("</ul>");
        htmlLines.push(`<ol class="list-decimal pl-4 space-y-1 my-1">`);
        inList = "ol";
      }
      htmlLines.push(`<li>${formatInline(trimmed.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }

    if (inList) {
      htmlLines.push(inList === "ul" ? "</ul>" : "</ol>");
      inList = null;
    }

    htmlLines.push(trimmed === "" ? `<div class="h-1.5"></div>` : `<div>${formatInline(ln)}</div>`);
  }

  if (inList) htmlLines.push(inList === "ul" ? "</ul>" : "</ol>");
  if (inTable) htmlLines.push("</tbody></table></div>");

  let result = htmlLines.join("");
  blocks.forEach((b, i) => {
    result = result.replace(`__WEVLO_CODE_BLOCK_${i}__`, b);
  });
  return result;
}

window.updateAiSetting = (key, val) => {
  aiState.settings[key] = val;
  saveAiSettings();
  refreshAiUiOnly();
};

window.updateAiProviderKey = (provider, val) => {
  aiState.settings.keys[provider] = val;
  saveAiSettings();
};

window.updateAiProviderModel = (provider, val) => {
  aiState.settings.models[provider] = val;
  saveAiSettings();
  refreshAiUiOnly();
};

window.loadAiProviderModelsBtn = async (provider) => {
  try {
    window.showToast?.(`Loading ${AI_PROVIDERS[provider]?.name || provider} models...`, "info");
    const list = await fetchProviderModels(provider);
    refreshAiUiOnly();
    if (window.render && window.state?.route === "#/settings") window.render();
    window.showToast?.(`✔ Loaded ${list.length} models!`, "success");
  } catch (err) {
    window.showToast?.(err.message, "error");
  }
};

window.openWevloAiDrawer = (open = true) => {
  aiState.drawerOpen = open;
  refreshAiUiOnly();
  if (open) {
    setTimeout(() => document.getElementById("wevloAiInput")?.focus(), 120);
  }
};

function getWorkspaceContextBadge() {
  const st = window.state || {};
  if (aiState.settings.mode === "chat") return "💬 Daily Chat";
  const lp = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0];
  if (st.selectedGhRepo && st.githubToken && (st.ghIdeOpen || st.route === "#/github-build" || !lp)) {
    return `🐙 GitHub: ${st.selectedGhRepo.split("/")[1]}`;
  }
  if (lp) return `📁 App: ${lp.name}`;
  if (st.selectedGhRepo && st.githubToken) return `🐙 GitHub: ${st.selectedGhRepo.split("/")[1]}`;
  return "✨ Ready";
}

function renderAiSettingsInnerHtml() {
  const s = aiState.settings;
  const p = s.provider || "gemini";
  const provInfo = AI_PROVIDERS[p] || AI_PROVIDERS.gemini;
  const modelList = Array.from(
    new Set([...(s.fetchedModels?.[p] || []), ...(provInfo.models || []), s.models?.[p]].filter(Boolean))
  );

  return `
    <div class="space-y-3 text-xs">
      <!-- Provider Switcher -->
      <div class="grid grid-cols-3 gap-1.5">
        ${Object.values(AI_PROVIDERS)
          .map(
            (pr) => `
          <button type="button" onclick="updateAiSetting('provider', '${pr.id}')" class="py-2.5 px-2 rounded-2xl border font-bold text-center transition ${
              p === pr.id ? "border-violet-600 bg-violet-500/15 text-violet-700 dark:text-violet-300" : "border-soft text-muted"
            }">${pr.badge}</button>`
          )
          .join("")}
      </div>

      <!-- API Key -->
      <div>
        <div class="flex items-center justify-between">
          <label class="font-bold text-muted">${provInfo.name} API Key</label>
          <a href="${provInfo.helpUrl}" target="_blank" class="text-[11px] font-bold text-violet-600 underline">Get Key ↗</a>
        </div>
        <input type="password" value="${escapeAiHtml(s.keys[p] || "")}" oninput="updateAiProviderKey('${p}', this.value)" placeholder="${provInfo.keyPlaceholder}" class="studio-input w-full mt-1 border border-soft rounded-2xl px-3.5 py-2.5 bg-transparent font-mono" />
      </div>

      <!-- Model Selector -->
      <div>
        <div class="flex items-center justify-between">
          <label class="font-bold text-muted">Model</label>
          <button type="button" onclick="loadAiProviderModelsBtn('${p}')" class="text-[11px] font-bold text-violet-600 hover:underline">🔄 Load Live Models</button>
        </div>
        <select onchange="updateAiProviderModel('${p}', this.value)" class="studio-input w-full mt-1 border border-soft rounded-2xl px-3.5 py-2.5 bg-transparent font-bold">
          ${modelList.map((m) => `<option value="${escapeAiHtml(m)}" ${s.models[p] === m ? "selected" : ""}>${escapeAiHtml(m)}</option>`).join("")}
        </select>
        <input value="${escapeAiHtml(s.models[p] || "")}" onchange="updateAiProviderModel('${p}', this.value)" placeholder="Or type custom model ID..." class="studio-input w-full mt-1.5 border border-soft rounded-2xl px-3.5 py-2 text-[11px] bg-transparent font-mono" />
      </div>

      <!-- Persona & Voice Language -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label class="font-bold text-muted">AI Persona</label>
          <select onchange="updateAiSetting('persona', this.value)" class="studio-input w-full mt-1 border border-soft rounded-2xl px-3 py-2 bg-transparent font-bold">
            ${Object.values(AI_PERSONAS)
              .map((ps) => `<option value="${ps.id}" ${s.persona === ps.id ? "selected" : ""}>${ps.label}</option>`)
              .join("")}
          </select>
        </div>
        <div>
          <label class="font-bold text-muted">Voice Mic Language</label>
          <select onchange="updateAiSetting('speechLang', this.value)" class="studio-input w-full mt-1 border border-soft rounded-2xl px-3 py-2 bg-transparent font-bold">
            <option value="bn-BD" ${s.speechLang === "bn-BD" ? "selected" : ""}>🇧🇩 বাংলা (Bangladesh)</option>
            <option value="bn-IN" ${s.speechLang === "bn-IN" ? "selected" : ""}>🇮🇳 বাংলা (India)</option>
            <option value="en-US" ${s.speechLang === "en-US" ? "selected" : ""}>🇺🇸 English (US)</option>
          </select>
        </div>
      </div>

      <!-- Custom Memory / Instructions -->
      <div>
        <label class="font-bold text-muted">Custom Memory &amp; Instructions (সকল চ্যাটে মনে রাখবে)</label>
        <textarea rows="2" placeholder="যেমন: আমার নাম..., সব সময় বাংলায় সহজভাবে উত্তর দেবে..." oninput="aiState.settings.customMemory=this.value; saveAiSettings()" class="w-full mt-1 border border-soft rounded-2xl px-3.5 py-2.5 bg-transparent text-xs focus:outline-none focus:border-violet-500">${escapeAiHtml(s.customMemory || "")}</textarea>
      </div>

      <!-- Behavior Toggles -->
      <div class="surface-soft border border-soft rounded-2xl px-3.5 divide-y border-soft">
        <div class="flex items-center justify-between py-2.5 gap-2">
          <div>
            <b class="block">Real-Time Streaming</b>
            <span class="text-[10px] text-muted">লাইভ টাইপিং এফেক্টে দ্রুত উত্তর দেখাবে</span>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${s.streamEnabled !== false ? "checked" : ""} onchange="updateAiSetting('streamEnabled', this.checked)" />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="flex items-center justify-between py-2.5 gap-2">
          <div>
            <b class="block">Auto-Apply AI Changes</b>
            <span class="text-[10px] text-muted">AI ফাইল তৈরি/এডিট করলে সাথে সাথে সেভ হবে</span>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${s.autoApply ? "checked" : ""} onchange="updateAiSetting('autoApply', this.checked)" />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="flex items-center justify-between py-2.5 gap-2">
          <div>
            <b class="block">Auto-Push GitHub Changes</b>
            <span class="text-[10px] text-muted">ON রাখলে AI সরাসরি GitHub Repo-তে ফাইল সেভ/পুশ করবে</span>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${s.autoCommitGithub !== false ? "checked" : ""} onchange="updateAiSetting('autoCommitGithub', this.checked)" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>`;
}

function renderChatHistoryDrawerHtml() {
  if (!aiState.historyOpen) return "";
  const q = (aiState.threadSearch || "").toLowerCase();
  const threads = aiState.threads.filter((t) => (t.title || "").toLowerCase().includes(q));
  return `
    <div class="absolute inset-0 z-30 flex">
      <div class="w-72 surface-card border-r border-soft h-full flex flex-col p-3.5 space-y-3 shadow-2xl">
        <div class="flex items-center justify-between">
          <h4 class="font-extrabold text-sm">💬 Chat History (${aiState.threads.length})</h4>
          <button type="button" onclick="aiState.historyOpen=false; refreshAiUiOnly()" class="p-1.5 rounded-xl surface-soft border border-soft text-xs font-bold">✕</button>
        </div>
        <button type="button" onclick="createNewAiThread()" class="w-full btn-purple py-2.5 rounded-2xl text-xs font-extrabold">+ New Chat</button>
        <input value="${escapeAiHtml(aiState.threadSearch || "")}" oninput="aiState.threadSearch=this.value; refreshAiUiOnly()" placeholder="Search chats..." class="w-full border border-soft rounded-xl px-3 py-2 text-xs bg-transparent focus:outline-none focus:border-violet-500" />
        <div class="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
          ${threads
            .map((t) => {
              const active = t.id === aiState.activeThreadId;
              return `
                <div class="p-2.5 rounded-2xl border transition ${active ? "border-violet-600 bg-violet-500/12" : "border-soft surface-soft"} space-y-1.5">
                  <button type="button" onclick="switchAiThread('${t.id}')" class="w-full text-left flex items-center justify-between gap-1.5">
                    <span class="font-bold text-xs truncate">${t.pinned ? "📌 " : ""}${escapeAiHtml(t.title || "New Chat")}</span>
                    <span class="text-[10px] text-muted shrink-0">${(t.messages || []).length}</span>
                  </button>
                  <div class="flex items-center justify-between text-[10px] text-muted">
                    <span>${escapeAiHtml(t.updatedAt || "")}</span>
                    <div class="flex items-center gap-2 font-bold">
                      <button type="button" onclick="togglePinAiThread('${t.id}')" title="Pin">📌</button>
                      <button type="button" onclick="renameAiThread('${t.id}')" title="Rename">✎</button>
                      <button type="button" onclick="exportAiThreadMarkdown('${t.id}')" title="Export .md">⬇</button>
                      <button type="button" onclick="deleteAiThread('${t.id}')" title="Delete" class="text-rose-500">🗑</button>
                    </div>
                  </div>
                </div>`;
            })
            .join("")}
        </div>
      </div>
      <div onclick="aiState.historyOpen=false; refreshAiUiOnly()" class="flex-1 bg-black/50 backdrop-blur-xs"></div>
    </div>`;
}

function renderAiChatInnerHtml(isFullPage = false) {
  const s = aiState.settings;
  const prov = AI_PROVIDERS[s.provider] || AI_PROVIDERS.gemini;
  const persona = AI_PERSONAS[s.persona] || AI_PERSONAS.auto;
  const hasKey = !!(s.keys[s.provider] || "").trim();
  const inputId = isFullPage ? "wevloAiPageInput" : "wevloAiInput";
  const thread = getActiveThread();
  const msgs = thread.messages || [];

  const quickChips = [
    ["🔍 রেপোর খালি ফাইল ও কোড ঠিক করো", "আমার বর্তমান GitHub রিপোজিটরি বা প্রজেক্টের সব ফাইল পরীক্ষা করো। যে ফাইলে কোনো কোড লেখা নেই (খালি ফাইল) বা যে কারণে ওয়েবসাইট/অ্যাপ কাজ করছে না, অন্য ফাইলগুলো পড়ে সেই খালি ফাইলে সম্পূর্ণ কোড লিখে ঠিক করে দাও।"],
    ["✨ ক্যালকুলেটর ওয়েব অ্যাপ বানাও", "একটি আধুনিক ও সুন্দর ক্যালকুলেটর ওয়েব অ্যাপ (HTML, CSS, JS) তৈরি করে দাও।"],
    ["📝 নোটস/টুডু অ্যাপ তৈরি করো", "সুন্দর ডিজাইনের একটি বাংলা/ইংরেজি To-Do Notes অ্যাপ বানিয়ে দাও যাতে ডেটা সেভ থাকে।"],
    ["💡 দৈনন্দিন রুটিন ও টিপস", "আজকের দিনটি প্রোডাক্টিভভাবে কাটানোর জন্য আমার একটি স্মার্ট ডেইলি রুটিন বানিয়ে দাও।"]
  ];

  const streamPreview = getVisibleStreamingText(aiState.streamingText || "");
  const streamFilesTxt = streamPreview.filesDetected?.length
    ? ` (${streamPreview.filesDetected.map((f) => escapeAiHtml(f)).join(", ")})`
    : "";

  return `
    <div class="relative flex flex-col h-full w-full overflow-hidden">
      ${renderChatHistoryDrawerHtml()}

      <!-- Top Header -->
      <div class="px-3.5 py-2.5 border-b border-soft flex items-center justify-between gap-2 shrink-0">
        <div class="flex items-center gap-2 min-w-0">
          <button type="button" onclick="aiState.historyOpen=!aiState.historyOpen; refreshAiUiOnly()" title="Chat History" class="p-2 rounded-xl surface-soft border border-soft text-xs font-bold shrink-0">☰</button>
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <h3 class="font-extrabold text-xs sm:text-sm truncate">${escapeAiHtml(thread.title || "Wevlo AI")}</h3>
              <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 shrink-0">${prov.badge}</span>
            </div>
            <p class="text-[10px] text-muted truncate">${escapeAiHtml(getWorkspaceContextBadge())} • ${persona.label} • ${s.autoApply ? "⚡ Auto" : "👁 Manual"}</p>
          </div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" onclick="createNewAiThread()" title="New Chat" class="px-2.5 py-1.5 rounded-xl bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[11px] font-extrabold">+ New</button>
          <button type="button" onclick="exportAiThreadMarkdown('${thread.id}')" title="Export Chat" class="hidden sm:inline-block px-2.5 py-1.5 rounded-xl border border-soft text-[11px] font-bold">⬇</button>
          <button type="button" onclick="aiState.settingsTabOpen=!aiState.settingsTabOpen; refreshAiUiOnly()" class="px-2.5 py-1.5 rounded-xl border border-soft text-[11px] font-bold ${aiState.settingsTabOpen ? "btn-purple" : ""}">⚙</button>
          ${!isFullPage ? `<button type="button" onclick="openWevloAiDrawer(false)" class="p-2 rounded-xl surface-soft border border-soft text-xs font-bold">✕</button>` : ""}
        </div>
      </div>

      ${
        aiState.settingsTabOpen || !hasKey
          ? `<div class="p-4 border-b border-soft surface-soft overflow-y-auto max-h-[58vh] shrink-0">
              ${!hasKey ? `<div class="mb-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300">🔑 শুরু করতে আপনার Gemini (ফ্রি), Groq বা OpenAI API Key নিচে বসান:</div>` : ""}
              ${renderAiSettingsInnerHtml()}
              <button type="button" onclick="aiState.settingsTabOpen=false; refreshAiUiOnly()" class="mt-3 w-full btn-purple py-2.5 rounded-2xl text-xs font-bold">Done → Back to Chat</button>
            </div>`
          : ""
      }

      <!-- Messages Area -->
      <div id="wevloAiScroll" class="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5 min-h-0">
        ${
          msgs.length === 0 && !aiState.busy
            ? `<div class="py-5 text-center space-y-4">
                <div class="w-14 h-14 rounded-3xl icon-box-purple mx-auto flex items-center justify-center text-2xl shadow-lg">✨</div>
                <div class="space-y-1 max-w-sm mx-auto">
                  <p class="font-extrabold text-sm sm:text-base">আসসালামু আলাইকুম! আমি আপনার Wevlo AI</p>
                  <p class="text-xs text-muted leading-relaxed">আপনার GitHub রেপো/লোকাল কোড পড়ে খালি বা ভাঙা ফাইল ঠিক করা, নতুন অ্যাপ বানানো, ছবি/ফাইল দেখা ও ভয়েস চ্যাট—সব এখানেই হবে!</p>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg mx-auto text-left">
                  ${quickChips
                    .map(
                      ([lbl, pr]) => `
                    <button type="button" data-prompt="${escapeAiHtml(pr)}" onclick="sendWevloAiMessage(this.dataset.prompt)" class="p-3 rounded-2xl surface-soft border border-soft hover:border-violet-500/50 text-xs font-bold transition active:scale-[0.98]">${lbl}</button>`
                    )
                    .join("")}
                </div>
              </div>`
            : msgs
                .map((m, idx) => {
                  if (m.role === "user") {
                    const atts = m.attachments || [];
                    return `
                      <div class="flex flex-col items-end gap-1 group">
                        ${
                          atts.length
                            ? `<div class="flex flex-wrap justify-end gap-1.5 max-w-[85%]">${atts
                                .map((a) =>
                                  a.isImage && a.dataUrl
                                    ? `<img src="${a.dataUrl}" class="w-20 h-20 rounded-2xl object-cover border border-violet-500/40" />`
                                    : `<span class="px-2.5 py-1 rounded-xl surface-soft border border-soft text-[10px] font-bold">📎 ${escapeAiHtml(a.name)}</span>`
                                )
                                .join("")}</div>`
                            : ""
                        }
                        <div class="max-w-[85%] btn-purple px-4 py-2.5 rounded-2xl rounded-br-sm text-xs leading-relaxed whitespace-pre-wrap">${escapeAiHtml(m.content)}</div>
                        <div class="flex items-center gap-2 text-[10px] text-muted px-1">
                          <span>${escapeAiHtml(m.time || "")}</span>
                          <button type="button" onclick="startEditAiMessage(${idx})" class="hover:text-violet-600 font-bold">✎ Edit</button>
                        </div>
                      </div>`;
                  }
                  const isSpeaking = aiState.speakingMsgId === m.id;
                  return `
                    <div class="flex flex-col items-start gap-1">
                      <div class="max-w-[94%] surface-soft border ${m.isError ? "border-rose-500/40 bg-rose-500/10" : "border-soft"} px-4 py-3 rounded-2xl rounded-bl-sm text-xs leading-relaxed space-y-2.5">
                        <div>${formatAiMarkdownHtml(m.content)}</div>
                        ${
                          m.plan
                            ? `<div class="p-3 rounded-2xl border border-violet-500/30 bg-violet-500/10 space-y-2">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                  <span class="font-extrabold text-[11px] text-violet-700 dark:text-violet-300">${m.applied ? "⚡ Auto-Applied" : "📋 Proposed Changes"}</span>
                                  <div class="flex items-center gap-1.5">
                                    ${
                                      m.applied && m.previewProjectId
                                        ? `<button type="button" onclick="openAiCreatedPreview('${m.previewProjectId}')" class="btn-purple px-2.5 py-1 rounded-xl font-bold text-[10px]">▶ Live Preview</button>`
                                        : ""
                                    }
                                    ${
                                      m.applied && m.snapshotId
                                        ? `<button type="button" onclick="revertAiSnapshot('${m.snapshotId}')" class="px-2.5 py-1 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold text-[10px]">↩ Undo</button>`
                                        : !m.applied
                                        ? `<button type="button" onclick="applyAiPlanManually(${idx})" class="btn-purple px-3 py-1 rounded-xl font-bold text-[10px]">✅ Apply Now</button>`
                                        : ""
                                    }
                                  </div>
                                </div>
                                ${
                                  (m.appliedLog || []).length
                                    ? `<div class="space-y-1 text-[11px] font-semibold">${m.appliedLog.map((l) => `<div>${escapeAiHtml(l)}</div>`).join("")}</div>`
                                    : `<div class="text-[11px] text-muted">${(m.plan.actions || []).length} action(s) ready</div>`
                                }
                              </div>`
                            : ""
                        }
                      </div>
                      <div class="flex items-center gap-3 text-[10px] text-muted px-1 font-bold">
                        <span>${escapeAiHtml(m.time || "")}</span>
                        <button type="button" onclick="navigator.clipboard?.writeText(aiState.threads.find(t=>t.id===aiState.activeThreadId)?.messages[${idx}]?.content || ''); window.showToast?.('Copied!','success')" class="hover:text-violet-600">📋 Copy</button>
                        <button type="button" onclick="toggleSpeakAiMsg('${m.id}')" class="${isSpeaking ? "text-violet-600" : "hover:text-violet-600"}">${isSpeaking ? "⏹ Stop Voice" : "🔊 Listen"}</button>
                        <button type="button" onclick="regenerateAiMessage(${idx})" class="hover:text-violet-600">🔄 Retry</button>
                      </div>
                    </div>`;
                })
                .join("")
        }

        ${
          aiState.busy
            ? `<div class="flex flex-col items-start gap-1.5">
                <div id="wevloAiStreamBubble" class="max-w-[94%] surface-soft border border-violet-500/35 px-4 py-3 rounded-2xl rounded-bl-sm text-xs leading-relaxed">
                  ${
                    streamPreview.visible
                      ? formatAiMarkdownHtml(streamPreview.visible)
                      : `<span class="flex items-center gap-2 font-bold text-violet-600"><span class="spinner"></span><span>${escapeAiHtml(aiState.statusText || "Thinking...")}</span></span>`
                  }
                  ${
                    streamPreview.buildingActions
                      ? `<div class="mt-2.5 p-2.5 rounded-xl bg-violet-500/15 border border-violet-500/35 text-[11px] font-bold text-violet-600 dark:text-violet-300 flex items-center gap-2"><span class="spinner"></span><span>⚡ Writing full code${streamFilesTxt}...</span></div>`
                      : ""
                  }
                </div>
              </div>`
            : ""
        }
      </div>

      <!-- Composer Area -->
      <div class="p-3 border-t border-soft pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 shrink-0">
        ${
          aiState.editingMsgIdx !== null
            ? `<div class="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-between text-[11px] font-bold text-amber-700 dark:text-amber-300">
                <span>✎ Editing message...</span>
                <button type="button" onclick="cancelEditAiMessage()" class="underline">Cancel</button>
              </div>`
            : ""
        }

        ${
          aiState.pendingAttachments.length > 0
            ? `<div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                ${aiState.pendingAttachments
                  .map(
                    (a, i) => `
                  <div class="relative shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl surface-soft border border-soft text-[11px] font-bold">
                    ${a.isImage && a.dataUrl ? `<img src="${a.dataUrl}" class="w-6 h-6 rounded-lg object-cover" />` : `<span>📄</span>`}
                    <span class="max-w-[110px] truncate">${escapeAiHtml(a.name)}</span>
                    <button type="button" onclick="removePendingAttachment(${i})" class="text-rose-500 pl-1">×</button>
                  </div>`
                  )
                  .join("")}
              </div>`
            : ""
        }

        <div class="flex items-center justify-between gap-2 text-[11px]">
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <label class="px-2.5 py-1.5 rounded-xl surface-soft border border-soft font-bold cursor-pointer shrink-0 hover:border-violet-500/40" title="Attach Image or Code File">
              📎 Image/File
              <input type="file" multiple accept="image/*,.txt,.js,.ts,.java,.kt,.dart,.py,.html,.css,.json,.xml,.gradle,.yml,.yaml,.md,.log" class="hidden" onchange="handleAiFileAttach(event)" />
            </label>
            <button type="button" onclick="toggleAiVoiceInput()" class="px-2.5 py-1.5 rounded-xl border font-bold shrink-0 ${aiState.listening ? "bg-rose-600 text-white border-rose-600 animate-pulse" : "surface-soft border-soft"}">${aiState.listening ? "🎤 Listening..." : "🎤 Voice"}</button>
            <select onchange="updateAiSetting('mode', this.value)" class="border border-soft rounded-xl px-2 py-1.5 font-bold bg-transparent shrink-0">
              <option value="auto" ${s.mode === "auto" ? "selected" : ""}>⚡ Smart Auto</option>
              <option value="agent" ${s.mode === "agent" ? "selected" : ""}>🛠 App Agent</option>
              <option value="chat" ${s.mode === "chat" ? "selected" : ""}>💬 Daily Chat</option>
            </select>
          </div>
          <button type="button" onclick="clearWevloAiChat()" title="Clear This Chat" class="text-rose-500 font-bold shrink-0 px-1.5">Clear</button>
        </div>

        <div class="flex items-end gap-2">
          <textarea id="${inputId}" rows="1" placeholder="অ্যাপ বানাতে, খালি ফাইল ঠিক করতে বা যেকোনো কিছু জানতে লিখুন..." oninput="aiState.inputDraft=this.value; this.style.height='auto'; this.style.height=Math.min(this.scrollHeight,120)+'px'" onkeydown="if(event.key==='Enter' && !event.shiftKey){event.preventDefault(); sendWevloAiMessage()}" class="studio-input flex-1 border border-soft rounded-2xl px-4 py-2.5 bg-transparent text-xs focus:outline-none focus:border-violet-500 resize-none max-h-[120px]">${escapeAiHtml(aiState.inputDraft || "")}</textarea>
          ${
            aiState.busy
              ? `<button type="button" onclick="stopWevloAiStream()" class="bg-rose-600 hover:bg-rose-700 text-white h-11 px-4 rounded-2xl text-xs font-extrabold shrink-0">⏹ Stop</button>`
              : `<button type="button" onclick="sendWevloAiMessage()" class="btn-purple h-11 px-4 rounded-2xl text-xs font-extrabold shrink-0">${aiState.editingMsgIdx !== null ? "Update →" : "Send →"}</button>`
          }
        </div>
      </div>
    </div>`;
}

function ensureAiFloatingMount() {
  if (!document.getElementById("wevloAiFab")) {
    const fab = document.createElement("button");
    fab.id = "wevloAiFab";
    fab.type = "button";
    fab.title = "Open Wevlo AI Agent";
    fab.onclick = () => window.openWevloAiDrawer(true);
    fab.className = "fixed bottom-[max(84px,calc(env(safe-area-inset-bottom)+74px))] lg:bottom-6 right-4 z-[54] btn-purple h-12 px-4 rounded-full shadow-2xl flex items-center gap-2 text-xs font-extrabold active:scale-95 transition";
    fab.innerHTML = `<span>✨</span><span>Wevlo AI</span>`;
    document.body.appendChild(fab);
  }

  if (!document.getElementById("wevloAiDrawerOverlay")) {
    const ov = document.createElement("div");
    ov.id = "wevloAiDrawerOverlay";
    ov.onclick = (e) => {
      if (e.target === ov) window.openWevloAiDrawer(false);
    };
    ov.className = "fixed inset-0 z-[72] hidden items-end sm:items-center justify-end bg-slate-950/60 backdrop-blur-sm sm:p-4";
    ov.innerHTML = `<div id="wevloAiDrawerBox" class="surface-card text-main w-full sm:max-w-lg h-[90dvh] sm:h-[88vh] rounded-t-[30px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden animate-slide-up"></div>`;
    document.body.appendChild(ov);
  }
}

export function refreshAiUiOnly() {
  ensureAiFloatingMount();
  const fab = document.getElementById("wevloAiFab");
  const ov = document.getElementById("wevloAiDrawerOverlay");
  const box = document.getElementById("wevloAiDrawerBox");
  const onFullAiPage = window.state?.route === "#/ai";

  if (fab) {
    const inIde =
      (window.state?.route === "#/editor" && window.state?.projects?.length > 0) ||
      (window.state?.route === "#/github-build" && window.state?.ghIdeOpen);
    fab.classList.toggle("hidden", onFullAiPage);
    fab.style.bottom = inIde ? "76px" : "";
  }

  if (ov && box) {
    if (aiState.drawerOpen && !onFullAiPage) {
      ov.classList.remove("hidden");
      ov.classList.add("flex");
      box.innerHTML = renderAiChatInnerHtml(false);
    } else {
      ov.classList.add("hidden");
      ov.classList.remove("flex");
    }
  }

  const fullHost = document.getElementById("wevloAiFullPageHost");
  if (fullHost && onFullAiPage) {
    fullHost.innerHTML = renderAiChatInnerHtml(true);
  }

  const scroller = document.getElementById("wevloAiScroll");
  if (scroller) scroller.scrollTop = scroller.scrollHeight;
}

export function renderWevloAiPage() {
  return `
    <div id="wevloAiFullPageHost" class="wevlo-card h-[calc(100dvh-165px)] lg:h-[calc(100vh-115px)] min-h-[480px] flex flex-col overflow-hidden">
      ${renderAiChatInnerHtml(true)}
    </div>`;
}

export function renderWevloAiSettingsCard() {
  return `
    <div class="wevlo-card p-5 space-y-4 text-xs">
      <div class="flex items-center gap-3 pb-2 border-b border-soft">
        <span class="w-10 h-10 rounded-2xl icon-box-purple flex items-center justify-center text-lg">✨</span>
        <div>
          <h2 class="text-base font-extrabold">Wevlo AI Agent (Gemini • Groq • OpenAI)</h2>
          <p class="text-[11px] text-muted">API Key, Model, Persona, Memory &amp; GitHub Auto-Push settings</p>
        </div>
      </div>
      ${renderAiSettingsInnerHtml()}
    </div>`;
}

window.aiState = aiState;
window.refreshAiUiOnly = refreshAiUiOnly;
window.renderWevloAiPage = renderWevloAiPage;
window.renderWevloAiSettingsCard = renderWevloAiSettingsCard;

ensureAiFloatingMount();
refreshAiUiOnly();
// === END OF FILE: wevlo-ai-agent.js ===

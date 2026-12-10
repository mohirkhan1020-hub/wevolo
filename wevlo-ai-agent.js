// === START OF FILE: wevlo-ai-agent.js — PART 1 OF 3 ===
// Wevlo AI Agent (Google Gemini + Groq + OpenAI | Auto-Apply + Code Context + Daily Chat)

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

function loadAiSettings() {
  const saved = JSON.parse(localStorage.getItem("wevlo_ai_settings") || "null");
  return {
    provider: saved?.provider || "gemini",
    autoApply: saved?.autoApply !== undefined ? !!saved.autoApply : true,
    autoCommitGithub: saved?.autoCommitGithub !== undefined ? !!saved.autoCommitGithub : false,
    mode: saved?.mode || "auto", // "auto" | "agent" | "chat"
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

const aiState = {
  settings: loadAiSettings(),
  drawerOpen: false,
  settingsTabOpen: false,
  busy: false,
  statusText: "",
  messages: JSON.parse(localStorage.getItem("wevlo_ai_messages") || "[]"),
  snapshots: JSON.parse(localStorage.getItem("wevlo_ai_snapshots") || "[]"),
  inputDraft: ""
};

function saveAiSettings() {
  localStorage.setItem("wevlo_ai_settings", JSON.stringify(aiState.settings));
}

function saveAiMessages() {
  aiState.messages = aiState.messages.slice(-40);
  localStorage.setItem("wevlo_ai_messages", JSON.stringify(aiState.messages));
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
// Dynamic Model Fetcher (Always stays up-to-date)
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
// Live Project & GitHub Context Reader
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

async function collectStudioContext(includeExtraGhFiles = true) {
  const st = window.state || {};
  const activeLocalProj = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0] || null;

  // Flush live CodeMirror buffer so AI always sees latest unsaved typing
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
    githubConnected: !!st.githubToken,
    githubUser: st.githubUser?.login || "",
    activeTarget: st.ghIdeOpen && st.selectedGhRepo ? "github" : activeLocalProj ? "local" : "none",
    localProject: null,
    githubRepo: null
  };

  if (activeLocalProj) {
    const localFiles = Array.isArray(activeLocalProj.files) && activeLocalProj.files.length
      ? activeLocalProj.files.map((f) => ({ name: f.name, content: (f.content || "").slice(0, 8000) }))
      : [
          { name: "index.html", content: (activeLocalProj.html || "").slice(0, 8000) },
          { name: "styles.css", content: (activeLocalProj.css || "").slice(0, 5000) },
          { name: "script.js", content: (activeLocalProj.js || "").slice(0, 5000) }
        ];
    ctx.localProject = {
      id: activeLocalProj.id,
      name: activeLocalProj.name,
      type: activeLocalProj.type,
      pkgName: activeLocalProj.pkgName || "",
      activeFile: st.edActiveFile || localFiles[0]?.name || "index.html",
      files: localFiles
    };
  }

  if (st.selectedGhRepo && st.githubToken) {
    const treePaths = (st.ghTreeFiles || []).map((f) => f.path).slice(0, 120);
    const keySnippets = [];

    if (st.ghIdeActivePath && st.ghIdeContent && !/\.(png|jpe?g|webp|gif|jks)$/i.test(st.ghIdeActivePath)) {
      keySnippets.push({ path: st.ghIdeActivePath, content: st.ghIdeContent.slice(0, 10000), active: true });
    }

    // Include unsaved drafts
    const prefix = `${st.selectedGhRepo}::`;
    for (const [k, val] of Object.entries(st.ghDrafts || {})) {
      if (k.startsWith(prefix)) {
        const p = k.slice(prefix.length);
        if (p !== st.ghIdeActivePath && typeof val === "string") {
          keySnippets.push({ path: p, content: val.slice(0, 6000), unsaved: true });
        }
      }
    }

    // Fetch up to 3 core config/entry files if not already loaded
    if (includeExtraGhFiles && treePaths.length > 0 && keySnippets.length < 4) {
      const priorityCandidates = [
        "app/build.gradle",
        "app/build.gradle.kts",
        "app/src/main/AndroidManifest.xml",
        "pubspec.yaml",
        "lib/main.dart",
        "package.json",
        "capacitor.config.json",
        "www/index.html",
        "buildozer.spec",
        "main.py",
        ".github/workflows/wevlo-build.yml"
      ];
      const toFetch = priorityCandidates
        .filter((p) => treePaths.includes(p) && !keySnippets.some((s) => s.path === p))
        .slice(0, 3);

      for (const p of toFetch) {
        try {
          const res = await ghApiDirect(`/repos/${st.selectedGhRepo}/contents/${p}?ref=${encodeURIComponent(st.ghBranch || "main")}`);
          keySnippets.push({ path: p, content: aiFromBase64(res.content || "").slice(0, 5000) });
        } catch {}
      }
    }

    const ab = st.activeBuild;
    ctx.githubRepo = {
      fullName: st.selectedGhRepo,
      branch: st.ghBranch || "main",
      framework: st.ghManualFw || "auto",
      activePath: st.ghIdeActivePath || "",
      treePaths,
      openAndConfigFiles: keySnippets,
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
  const targetInfo = JSON.stringify(ctx, null, 2);
  return `You are **Wevlo AI**, an intelligent full-stack software engineer, Android/Flutter/Web App builder, and helpful daily-life assistant built directly inside **Wevlo Studio**.

CAPABILITIES:
1. For general / daily-life questions (writing, advice, math, planning, explanations): answer clearly, warmly, and naturally in the user's language (Bengali, Banglish, or English). Do NOT output any <wevlo_actions> block when no code/project changes are requested.
2. For coding, app building, debugging, or project tasks: analyze the user's workspace context below, explain concisely what you are doing, and output a **single** <wevlo_actions>...</wevlo_actions> JSON block with concrete actions so Wevlo Studio can AUTO-APPLY them immediately!

WORKSPACE CONTEXT:
${targetInfo}

ACTION SCHEMA (ONLY include when creating/modifying/fixing files, projects, or builds):
<wevlo_actions>
{
  "target": "local" | "github" | "new_local" | "new_github",
  "summary": "Short summary of what changed",
  "actions": [
    { "type": "create_web_project", "name": "App Name", "projectType": "html|multifile|webview", "files": [{ "name": "index.html", "content": "..." }, { "name": "styles.css", "content": "..." }, { "name": "script.js", "content": "..." }] },
    { "type": "create_github_repo", "repoName": "my-app", "framework": "java|kotlin|flutter|capacitor|python", "appName": "My App", "packageName": "com.wevlo.myapp", "private": true, "files": [{ "path": "...", "content": "..." }] },
    { "type": "upsert_file", "path": "index.html or app/src/main/...", "content": "FULL COMPLETE FILE CONTENT — NEVER use placeholders or '// rest of code'" },
    { "type": "delete_file", "path": "path/to/file" },
    { "type": "open_file", "path": "path/to/file" },
    { "type": "trigger_build" }
  ]
}
</wevlo_actions>

STRICT RULES:
- ALWAYS provide FULL, COMPLETE, production-ready code inside every "content" field. Never truncate or omit parts with comments like "// existing code".
- If the user asks to "build a new web app / website / game / tool" and wants a standalone app, use "create_web_project" (with modern responsive HTML/CSS/JS).
- If the user is currently inside GitHub IDE (activeTarget === "github") and asks to add/fix/update files in their Android/Flutter/Capacitor/Python repo, use "target": "github" with "upsert_file" / "delete_file" using exact repo paths!
- If the user wants a brand-new Android/Flutter/Kotlin/Python GitHub repo from scratch and GitHub is connected, use "create_github_repo" (include all required starter files like MainActivity, AndroidManifest.xml, build.gradle, settings.gradle, etc., or main.dart/pubspec.yaml).
- If the user is in Local Web Editor (activeTarget === "local") and asks to modify their current web project, use "target": "local" with "upsert_file" (e.g., index.html, styles.css, script.js).
- Only include "trigger_build" if the user explicitly asks to build/compile the APK right now.`;
}

// ======================================================
// Multi-Provider Unified API Caller (Gemini, Groq, OpenAI)
// ======================================================
async function callAiModel(userMessages, systemPrompt) {
  const provider = aiState.settings.provider || "gemini";
  const apiKey = (aiState.settings.keys[provider] || "").trim();
  const model = (aiState.settings.models[provider] || AI_PROVIDERS[provider].defaultModel).trim();

  if (!apiKey) {
    throw new Error(`Missing API Key for ${AI_PROVIDERS[provider].name}. Tap ⚙ AI Key to add it.`);
  }

  if (provider === "gemini") {
    const contents = userMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.4, maxOutputTokens: 8192 }
        })
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `Gemini Error (${res.status})`);
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    if (!text) throw new Error("Gemini returned an empty response.");
    return text;
  }

  // OpenAI & Groq (Chat Completions format)
  const url =
    provider === "groq"
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://api.openai.com/v1/chat/completions";

  const messages = [
    { role: "system", content: systemPrompt },
    ...userMessages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }))
  ];

  const payload = { model, messages };
  if (provider === "groq") payload.temperature = 0.4;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + apiKey
    },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `${AI_PROVIDERS[provider].name} Error (${res.status})`);
  const text = data.choices?.[0]?.message?.content || "";
  if (!text) throw new Error(`${AI_PROVIDERS[provider].name} returned an empty response.`);
  return text;
}

// ======================================================
// Structured Action Extractor
// ======================================================
function parseAiAgentResponse(rawText) {
  const tagMatch = rawText.match(/<wevlo_actions>([\s\S]*?)<\/wevlo_actions>/i);
  if (!tagMatch) {
    return { cleanText: rawText.trim(), plan: null };
  }
  const cleanText = rawText.replace(tagMatch[0], "").trim();
  let jsonStr = tagMatch[1].trim();
  // Strip accidental markdown ```json fences inside tag
  jsonStr = jsonStr.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    const plan = JSON.parse(jsonStr);
    if (plan && Array.isArray(plan.actions)) {
      return { cleanText: cleanText || plan.summary || "কাজটি সম্পন্ন হয়েছে!", plan };
    }
  } catch (e) {
    console.warn("AI action JSON parse error:", e);
  }
  return { cleanText: rawText.trim(), plan: null };
}
// === END OF PART 1 OF 3 ===
// === START OF FILE: wevlo-ai-agent.js — PART 2 OF 3 ===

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

  let target = plan.target;
  if (!target) {
    target = st.ghIdeOpen && st.selectedGhRepo ? "github" : "local";
  }

  let activeLocalProj = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0] || null;
  let lastOpenedLocalFile = "";
  let lastOpenedGhFile = "";
  let shouldTriggerBuild = false;

  for (const act of plan.actions || []) {
    if (act.type === "create_web_project") {
      const name = (act.name || "AI Web App").trim();
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "") || "aiapp";
      const prefix = (st.profile?.pkgPrefix || "com.wevlo").toLowerCase().replace(/[^a-z0-9.]/g, "") || "com.wevlo";
      const files = Array.isArray(act.files) && act.files.length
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
      target = "local";
      persistLocalProjectsFromAi();
      appliedLog.push(`🆕 Created web app "${name}" (${files.length} files)`);
      if (window.navigate) window.navigate("#/editor");
    }

    else if (act.type === "create_github_repo") {
      if (!st.githubToken) {
        appliedLog.push("⚠ GitHub not connected — could not create GitHub repo.");
        continue;
      }
      const { generateWorkflowYaml, buildFrameworkStarter, sanitizePackageName } = await import("./gradle-analyzer.js");
      const rawName = (act.repoName || act.appName || "wevlo-ai-app").trim();
      const repoName = rawName.replace(/\s+/g, "-").replace(/[^a-zA-Z0-9._-]/g, "-").replace(/^-+|-+$/g, "") || "wevlo-ai-app";
      const fw = act.framework || "java";
      const appName = act.appName || rawName;
      const pkgName = sanitizePackageName(act.packageName, `com.wevlo.${repoName.toLowerCase().replace(/[^a-z0-9]/g, "") || "app"}`);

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
      if (window.openGhVsCodeIde) {
        await window.openGhVsCodeIde(r.full_name, branch);
        if (window.navigate) window.navigate("#/github-build");
      }
      appliedLog.push(`🚀 Created GitHub ${fw.toUpperCase()} repo "${r.full_name}" (${entries.length} files)`);
    }

    else if (act.type === "upsert_file") {
      const filePath = (act.path || act.name || "").replace(/^\/+/, "");
      const content = act.content ?? "";
      if (!filePath) continue;

      if (target === "github" && st.selectedGhRepo && st.githubToken) {
        const repoFull = st.selectedGhRepo;
        const branch = st.ghBranch || "main";
        const draftK = `${repoFull}::${filePath}`;

        const prevContent =
          st.ghDrafts?.[draftK] !== undefined
            ? st.ghDrafts[draftK]
            : st.ghIdeActivePath === filePath
            ? st.ghIdeContent
            : null;
        snapshot.ghBackups.push({ repoFull, path: filePath, prevContent });

        if (!st.ghDrafts) st.ghDrafts = {};
        if (!st.ghDirtyMap) st.ghDirtyMap = {};
        if (!st.ghTreeFiles) st.ghTreeFiles = [];

        if (!st.ghTreeFiles.some((f) => f.path === filePath)) {
          st.ghTreeFiles.push({ path: filePath, sha: "ai-new" });
        }
        const parts = filePath.split("/");
        if (!st.ghExpandedFolders) st.ghExpandedFolders = {};
        for (let d = 1; d < parts.length; d++) {
          st.ghExpandedFolders[parts.slice(0, d).join("/")] = true;
        }

        if (aiState.settings.autoCommitGithub) {
          aiState.statusText = `Pushing ${filePath} to GitHub...`;
          refreshAiUiOnly();
          await ghPutAiFile(repoFull, filePath, content, `Wevlo AI: Update ${filePath}`, branch);
          delete st.ghDrafts[draftK];
          delete st.ghDirtyMap[draftK];
          if (st.ghIdeActivePath === filePath) {
            st.ghIdeContent = content;
            st.ghLastSavedContent = content;
            st.ghIdeDirty = false;
          }
          appliedLog.push(`☁ Updated & pushed "${filePath}" to GitHub`);
        } else {
          st.ghDrafts[draftK] = content;
          st.ghDirtyMap[draftK] = true;
          if (st.ghIdeActivePath === filePath) {
            st.ghIdeContent = content;
            st.ghIdeDirty = true;
          }
          appliedLog.push(`✏ Updated "${filePath}" in IDE draft (ready to Save/Build)`);
        }
        lastOpenedGhFile = filePath;
      } else {
        // Local Web Project upsert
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
        lastOpenedLocalFile = filePath;
        appliedLog.push(`✅ Updated local file "${filePath}"`);
      }
    }

    else if (act.type === "delete_file") {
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
    }

    else if (act.type === "open_file") {
      const fp = (act.path || "").replace(/^\/+/, "");
      if (target === "github") lastOpenedGhFile = fp;
      else lastOpenedLocalFile = fp;
    }

    else if (act.type === "trigger_build") {
      shouldTriggerBuild = true;
    }
  }

  // Open latest modified file & refresh UI seamlessly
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
    const draftVal = st.ghDrafts?.[`${st.selectedGhRepo}::${lastOpenedGhFile}`];
    if (draftVal !== undefined) st.ghIdeContent = draftVal;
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

  return { appliedLog, snapshotId: (snapshot.localBackup || snapshot.ghBackups.length > 0) ? snapshot.id : null };
}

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
    if (gb.prevContent === null) {
      delete st.ghDrafts?.[k];
      delete st.ghDirtyMap?.[k];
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
  const msg = aiState.messages[msgIndex];
  if (!msg?.plan || msg.applied) return;
  try {
    aiState.busy = true;
    aiState.statusText = "Applying changes...";
    refreshAiUiOnly();
    const { appliedLog, snapshotId } = await executeAiPlan(msg.plan);
    msg.applied = true;
    msg.appliedLog = appliedLog;
    msg.snapshotId = snapshotId;
    saveAiMessages();
    window.showToast?.("✔ AI changes applied!", "success");
  } catch (err) {
    window.showToast?.("Apply failed: " + err.message, "error");
  } finally {
    aiState.busy = false;
    aiState.statusText = "";
    refreshAiUiOnly();
  }
};

// ======================================================
// Chat Controller & Instant Error / Code Helpers
// ======================================================
window.sendWevloAiMessage = async (forcedPrompt = null) => {
  if (aiState.busy) return;
  const inp = document.getElementById("wevloAiInput") || document.getElementById("wevloAiPageInput");
  const text = (forcedPrompt !== null ? forcedPrompt : inp?.value || aiState.inputDraft || "").trim();
  if (!text) return;

  if (inp && forcedPrompt === null) inp.value = "";
  aiState.inputDraft = "";

  aiState.messages.push({
    id: "m_" + Date.now(),
    role: "user",
    content: text,
    time: new Date().toLocaleTimeString()
  });
  saveAiMessages();
  aiState.busy = true;
  aiState.statusText = "Reading workspace context...";
  refreshAiUiOnly();

  try {
    const isCodeMode = aiState.settings.mode !== "chat";
    const ctx = isCodeMode
      ? await collectStudioContext(true)
      : { route: window.state?.route || "#/", mode: "daily_chat_only" };

    const systemPrompt = buildAiSystemPrompt(ctx);
    const recentHistory = aiState.messages.slice(-10).map((m) => ({
      role: m.role,
      content: m.rawContent || m.content
    }));

    aiState.statusText = `${AI_PROVIDERS[aiState.settings.provider]?.badge || "AI"} thinking...`;
    refreshAiUiOnly();

    const rawReply = await callAiModel(recentHistory, systemPrompt);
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
      time: new Date().toLocaleTimeString()
    };

    if (plan && aiState.settings.autoApply) {
      aiState.statusText = "Auto-applying changes to your workspace...";
      refreshAiUiOnly();
      const { appliedLog, snapshotId } = await executeAiPlan(plan);
      assistantMsg.applied = true;
      assistantMsg.appliedLog = appliedLog;
      assistantMsg.snapshotId = snapshotId;
      window.showToast?.(`✔ AI applied ${appliedLog.length} update(s)!`, "success");
    }

    aiState.messages.push(assistantMsg);
    saveAiMessages();
  } catch (err) {
    aiState.messages.push({
      id: "m_" + (Date.now() + 1),
      role: "assistant",
      isError: true,
      content: `⚠ **Error:** ${err.message}`,
      time: new Date().toLocaleTimeString()
    });
    saveAiMessages();
  } finally {
    aiState.busy = false;
    aiState.statusText = "";
    refreshAiUiOnly();
    const scroller = document.getElementById("wevloAiScroll");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }
};

window.askAiToFixBuildError = async () => {
  const ab = window.state?.activeBuild;
  const errTxt = ab?.errorSummary || (ab?.compilerErrors || []).map((e) => `${e.file}:${e.line} ${e.message}`).join("; ");
  aiState.drawerOpen = true;
  refreshAiUiOnly();
  const prompt = errTxt
    ? `আমার GitHub APK Build ফেল করেছে। এই এররগুলো দেখো এবং ফাইল ঠিক করে দাও:\n${errTxt}`
    : `আমার বর্তমান প্রজেক্টে কোনো সমস্যা বা এরর থাকলে খুঁজে বের করে ঠিক করে দাও।`;
  await window.sendWevloAiMessage(prompt);
};

window.askAiAboutSelection = async () => {
  const cm = window.__wevloCM;
  const sel = cm?.getSelection()?.trim();
  aiState.drawerOpen = true;
  refreshAiUiOnly();
  if (sel) {
    const inp = document.getElementById("wevloAiInput");
    if (inp) {
      inp.value = `এই কোডটি দেখো (প্রয়োজনে ঠিক বা উন্নত করো):\n\`\`\`\n${sel.slice(0, 2000)}\n\`\`\``;
      inp.focus();
    }
  }
};

window.clearWevloAiChat = () => {
  aiState.messages = [];
  saveAiMessages();
  refreshAiUiOnly();
  window.showToast?.("Chat cleared!", "info");
};
// === END OF PART 2 OF 3 ===
// === START OF FILE: wevlo-ai-agent.js — PART 3 OF 3 ===

function formatAiMarkdownHtml(raw = "") {
  const escaped = escapeAiHtml(raw);
  // Extract fenced code blocks first
  const blocks = [];
  let text = escaped.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = blocks.length;
    blocks.push(
      `<div class="my-2 rounded-2xl overflow-hidden border border-slate-700/60 bg-[#141225] text-slate-100">
        <div class="px-3 py-1.5 bg-[#1e1b38] flex items-center justify-between text-[10px] font-bold text-purple-300">
          <span>${lang || "code"}</span>
          <button type="button" onclick="navigator.clipboard?.writeText(this.closest('div').nextElementSibling.innerText); window.showToast?.('Copied!','success')" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white">Copy</button>
        </div>
        <pre class="p-3 text-[11px] font-mono overflow-x-auto leading-relaxed"><code>${code}</code></pre>
      </div>`
    );
    return `__WEVLO_CODE_BLOCK_${idx}__`;
  });

  text = text
    .replace(/`([^`]+)`/g, `<code class="px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-300 font-mono text-[11px]">$1</code>`)
    .replace(/\*\*([^*]+)\*\*/g, `<b>$1</b>`)
    .replace(/\n/g, "<br/>");

  blocks.forEach((b, i) => {
    text = text.replace(`__WEVLO_CODE_BLOCK_${i}__`, b);
  });
  return text;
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
  if (aiState.settings.mode === "chat") return "💬 Daily Chat Mode";
  if (st.ghIdeOpen && st.selectedGhRepo) return `🐙 GitHub: ${st.selectedGhRepo.split("/")[1]}`;
  const lp = st.projects?.find((p) => p.id === st.activeProjectId) || st.projects?.[0];
  if (lp) return `📁 App: ${lp.name}`;
  return "✨ Ready to Build";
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

      <div>
        <div class="flex items-center justify-between">
          <label class="font-bold text-muted">${provInfo.name} API Key</label>
          <a href="${provInfo.helpUrl}" target="_blank" class="text-[11px] font-bold text-violet-600 underline">Get Key ↗</a>
        </div>
        <input type="password" value="${escapeAiHtml(s.keys[p] || "")}" oninput="updateAiProviderKey('${p}', this.value)" placeholder="${provInfo.keyPlaceholder}" class="studio-input w-full mt-1 border border-soft rounded-2xl px-3.5 py-2.5 bg-transparent font-mono" />
      </div>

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

      <div class="surface-soft border border-soft rounded-2xl px-3.5 divide-y border-soft">
        <div class="flex items-center justify-between py-3 gap-2">
          <div>
            <b class="block">Auto-Apply AI Changes</b>
            <span class="text-[10px] text-muted">AI ফাইল তৈরি/এডিট করলে সাথে সাথে সেভ হবে</span>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${s.autoApply ? "checked" : ""} onchange="updateAiSetting('autoApply', this.checked)" />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="flex items-center justify-between py-3 gap-2">
          <div>
            <b class="block">Auto-Push GitHub Changes</b>
            <span class="text-[10px] text-muted">OFF রাখলে IDE Draft-এ থাকবে, ON রাখলে সরাসরি GitHub-এ পুশ হবে</span>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" ${s.autoCommitGithub ? "checked" : ""} onchange="updateAiSetting('autoCommitGithub', this.checked)" />
            <span class="toggle-slider"></span>
          </label>
        </div>
      </div>
    </div>`;
}

function renderAiChatInnerHtml(isFullPage = false) {
  const s = aiState.settings;
  const prov = AI_PROVIDERS[s.provider] || AI_PROVIDERS.gemini;
  const hasKey = !!(s.keys[s.provider] || "").trim();
  const inputId = isFullPage ? "wevloAiPageInput" : "wevloAiInput";

  const quickChips = [
    ["✨ ক্যালকুলেটর অ্যাপ বানাও", "একটি আধুনিক ও সুন্দর ক্যালকুলেটর ওয়েব অ্যাপ (HTML, CSS, JS) তৈরি করে দাও।"],
    ["📝 নোটস/টুডু অ্যাপ তৈরি করো", "সুন্দর ডিজাইনের একটি বাংলা/ইংরেজি To-Do Notes অ্যাপ বানিয়ে দাও যাতে ডেটা সেভ থাকে।"],
    ["🛠 বর্তমান কোড ঠিক করো", "আমার বর্তমান প্রজেক্টের কোড চেক করে কোনো ভুল বা উন্নতির জায়গা থাকলে ঠিক করে দাও।"],
    ["💡 দৈনন্দিন রুটিন ও টিপস", "আজকের দিনটি প্রোডাক্টিভভাবে কাটানোর জন্য আমার একটি স্মার্ট ডেইলি রুটিন বানিয়ে দাও।"]
  ];

  return `
    <!-- Top Status & Mode Bar -->
    <div class="px-4 py-3 border-b border-soft flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-9 h-9 rounded-2xl icon-box-purple flex items-center justify-center shrink-0">✨</span>
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <h3 class="font-extrabold text-sm truncate">Wevlo AI Agent</h3>
            <span class="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300 shrink-0">${prov.badge}</span>
          </div>
          <p class="text-[10px] text-muted truncate">${escapeAiHtml(getWorkspaceContextBadge())} • ${s.autoApply ? "⚡ Auto-Apply ON" : "👁 Preview Mode"}</p>
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <select onchange="updateAiSetting('mode', this.value)" class="border border-soft rounded-xl px-2.5 py-1.5 text-[11px] font-bold bg-transparent">
          <option value="auto" ${s.mode === "auto" ? "selected" : ""}>Smart Auto</option>
          <option value="agent" ${s.mode === "agent" ? "selected" : ""}>App Agent</option>
          <option value="chat" ${s.mode === "chat" ? "selected" : ""}>Daily Chat</option>
        </select>
        <button type="button" onclick="aiState.settingsTabOpen=!aiState.settingsTabOpen; refreshAiUiOnly()" class="px-2.5 py-1.5 rounded-xl border border-soft text-[11px] font-bold ${aiState.settingsTabOpen ? "btn-purple" : ""}">⚙ Keys</button>
        <button type="button" onclick="clearWevloAiChat()" title="Clear Chat" class="px-2.5 py-1.5 rounded-xl border border-soft text-[11px] font-bold text-rose-500">🗑</button>
        ${!isFullPage ? `<button type="button" onclick="openWevloAiDrawer(false)" class="p-2 rounded-xl surface-soft border border-soft text-xs font-bold">✕</button>` : ""}
      </div>
    </div>

    ${
      aiState.settingsTabOpen || !hasKey
        ? `<div class="p-4 border-b border-soft surface-soft overflow-y-auto max-h-[55vh] shrink-0">
            ${!hasKey ? `<div class="mb-3 p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300">🔑 শুরু করতে আপনার Gemini (ফ্রি), Groq বা OpenAI API Key নিচে বসান:</div>` : ""}
            ${renderAiSettingsInnerHtml()}
            <button type="button" onclick="aiState.settingsTabOpen=false; refreshAiUiOnly()" class="mt-3 w-full btn-purple py-2.5 rounded-2xl text-xs font-bold">Done → Back to Chat</button>
          </div>`
        : ""
    }

    <!-- Messages Area -->
    <div id="wevloAiScroll" class="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 min-h-0">
      ${
        aiState.messages.length === 0
          ? `<div class="py-6 text-center space-y-4">
              <div class="w-14 h-14 rounded-3xl icon-box-purple mx-auto flex items-center justify-center text-2xl">✨</div>
              <div class="space-y-1 max-w-sm mx-auto">
                <p class="font-extrabold text-sm sm:text-base">আসসালামু আলাইকুম! আমি আপনার Wevlo AI</p>
                <p class="text-xs text-muted leading-relaxed">অ্যাপ বানাতে চান, কোডের এরর ঠিক করতে চান, নাকি দৈনন্দিন জীবনের কোনো সমস্যার সমাধান দরকার? আমাকে লিখে বলুন!</p>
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
          : aiState.messages
              .map((m, idx) => {
                if (m.role === "user") {
                  return `<div class="flex justify-end"><div class="max-w-[85%] btn-purple px-4 py-2.5 rounded-2xl rounded-br-sm text-xs leading-relaxed whitespace-pre-wrap">${escapeAiHtml(m.content)}</div></div>`;
                }
                return `
                  <div class="flex justify-start">
                    <div class="max-w-[92%] surface-soft border ${m.isError ? "border-rose-500/40 bg-rose-500/10" : "border-soft"} px-4 py-3 rounded-2xl rounded-bl-sm text-xs leading-relaxed space-y-2.5">
                      <div>${formatAiMarkdownHtml(m.content)}</div>
                      ${
                        m.plan
                          ? `<div class="p-3 rounded-2xl border border-violet-500/30 bg-violet-500/10 space-y-2">
                              <div class="flex items-center justify-between gap-2">
                                <span class="font-extrabold text-[11px] text-violet-700 dark:text-violet-300">${m.applied ? "⚡ Auto-Applied Actions" : "📋 Proposed Code Changes"}</span>
                                ${
                                  m.applied && m.snapshotId
                                    ? `<button type="button" onclick="revertAiSnapshot('${m.snapshotId}')" class="px-2.5 py-1 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-300 font-bold text-[10px]">↩ Undo</button>`
                                    : !m.applied
                                    ? `<button type="button" onclick="applyAiPlanManually(${idx})" class="btn-purple px-3 py-1 rounded-xl font-bold text-[10px]">✅ Apply Now</button>`
                                    : ""
                                }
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
                  </div>`;
              })
              .join("")
      }

      ${
        aiState.busy
          ? `<div class="flex items-center gap-2 text-xs font-bold text-violet-600 p-2"><span class="spinner"></span><span>${escapeAiHtml(aiState.statusText || "Thinking...")}</span></div>`
          : ""
      }
    </div>

    <!-- Input Composer -->
    <div class="p-3 border-t border-soft pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
      <div class="flex items-end gap-2">
        <textarea id="${inputId}" rows="1" placeholder="অ্যাপ বানাতে বা যেকোনো কিছু জানতে লিখুন..." oninput="aiState.inputDraft=this.value; this.style.height='auto'; this.style.height=Math.min(this.scrollHeight,120)+'px'" onkeydown="if(event.key==='Enter' && !event.shiftKey){event.preventDefault(); sendWevloAiMessage()}" class="studio-input flex-1 border border-soft rounded-2xl px-4 py-2.5 bg-transparent text-xs focus:outline-none focus:border-violet-500 resize-none max-h-[120px]">${escapeAiHtml(aiState.inputDraft || "")}</textarea>
        <button type="button" ${aiState.busy ? "disabled" : ""} onclick="sendWevloAiMessage()" class="btn-purple h-11 px-4 rounded-2xl text-xs font-extrabold shrink-0 disabled:opacity-50">${aiState.busy ? "..." : "Send →"}</button>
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
    ov.innerHTML = `<div id="wevloAiDrawerBox" class="surface-card text-main w-full sm:max-w-lg h-[88dvh] sm:h-[86vh] rounded-t-[30px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden animate-slide-up"></div>`;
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
    // On full IDE pages keep FAB slightly higher or hidden when AI page is open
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
    <div id="wevloAiFullPageHost" class="wevlo-card h-[calc(100dvh-170px)] lg:h-[calc(100vh-120px)] min-h-[460px] flex flex-col overflow-hidden">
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
          <p class="text-[11px] text-muted">Configure your API Key, Model &amp; Auto-Apply rules</p>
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
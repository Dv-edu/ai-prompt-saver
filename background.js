const STORAGE_KEY = "savedPrompts";
const SETTINGS_KEY = "settings";
const DEFAULT_SETTINGS = { autoSave: true, theme: "system", maxPrompts: 5000, duplicateWindowMs: 2500 };

const ALLOWED_DOMAINS = new Set([
  "chatgpt.com",
  "gemini.google.com",
  "chat.deepseek.com",
  "antigravity.google.com",
  "chat.qwen.ai"
]);

let writeQueue = Promise.resolve();

function enqueue(task) {
  const result = writeQueue.then(task, task);
  writeQueue = result.catch(() => {});
  return result;
}

function reply(sendResponse, value) {
  try {
    sendResponse(value);
  } catch (_) {}
}

function makeId() {
  return `${Date.now()}-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
}

function extractDomain(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  if (rawUrl === "manual" || rawUrl === "import") return rawUrl;
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch (_) {
    return "";
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return;
  if (message.type === "SAVE_PROMPT") {
    const prompt = typeof message.prompt === "string" ? message.prompt.trim() : "";
    if (!prompt) {
      reply(sendResponse, { ok: false, reason: "empty" });
      return;
    }

    const isExtensionPage =
      sender.id === chrome.runtime.id &&
      Boolean(sender.url?.startsWith(`chrome-extension://${chrome.runtime.id}/`));
    const tabDomain = extractDomain(sender.tab?.url);
    const isAllowedAiTab = sender.id === chrome.runtime.id && ALLOWED_DOMAINS.has(tabDomain);

    if (message.source === "automatic" && !isAllowedAiTab) {
      reply(sendResponse, { ok: false, reason: "unauthorized" });
      return;
    }
    if (message.source === "manual" && !isExtensionPage) {
      reply(sendResponse, { ok: false, reason: "unauthorized" });
      return;
    }

    enqueue(async () => {
      const data = await chrome.storage.local.get({ [STORAGE_KEY]: [], [SETTINGS_KEY]: DEFAULT_SETTINGS });
      const entries = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
      const settings = { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] || {}) };

      if (message.source === "automatic" && !settings.autoSave) {
        return { ok: false, reason: "automatic-disabled" };
      }

      const now = Date.now();
      const normalized = prompt.replace(/\s+/g, " ").toLocaleLowerCase();
      const windowMs = Math.max(0, Number(settings.duplicateWindowMs) || 0);
      const duplicate = entries.slice(0, 12).some(
        item =>
          typeof item.text === "string" &&
          item.text.replace(/\s+/g, " ").toLocaleLowerCase() === normalized &&
          now - Number(item.timestamp || 0) < windowMs
      );
      if (duplicate) return { ok: true, duplicate: true };

      const manualDomain = typeof message.domain === "string" ? message.domain.trim().toLowerCase() : "";
      const domain = isAllowedAiTab ? tabDomain : (manualDomain || "manual");

      const entry = {
        id: makeId(),
        text: prompt,
        timestamp: now,
        updatedAt: now,
        pageUrl: isAllowedAiTab ? sender.tab.url : "manual",
        domain,
        source: message.source === "automatic" ? "automatic" : "manual",
        favorite: false,
        tags: [],
        category: "Uncategorized"
      };

      entries.unshift(entry);
      const limit = Math.min(20000, Math.max(100, Number(settings.maxPrompts) || DEFAULT_SETTINGS.maxPrompts));
      await chrome.storage.local.set({ [STORAGE_KEY]: entries.slice(0, limit) });
      return { ok: true, id: entry.id, count: Math.min(entries.length, limit) };
    })
      .then(value => reply(sendResponse, value))
      .catch(error => reply(sendResponse, { ok: false, reason: error.message || "storage-error" }));
    return true;
  }
});

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.local.get(SETTINGS_KEY);
  if (!current[SETTINGS_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: DEFAULT_SETTINGS });
  }
});

const KEY = "savedPrompts";
const SETTINGS = "settings";
const $ = id => document.getElementById(id);
let prefs = { autoSave: true, theme: "system" };

function domainOf(entry) {
  if (entry.domain && typeof entry.domain === "string") return entry.domain.toLowerCase();
  if (entry.pageUrl && entry.pageUrl.startsWith("http")) {
    try {
      return new URL(entry.pageUrl).hostname.replace(/^www\./, "").toLowerCase();
    } catch (_) {}
  }
  return "manual";
}

function applyTheme() {
  const dark =
    prefs.theme === "dark" ||
    (prefs.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.body.dataset.theme = dark ? "dark" : "light";
}

function load() {
  chrome.storage.local.get({ [KEY]: [], [SETTINGS]: prefs }, data => {
    prefs = { ...prefs, ...(data[SETTINGS] || {}) };
    applyTheme();
    const entries = Array.isArray(data[KEY]) ? data[KEY] : [];
    $("count").textContent = entries.length;
    $("autosave").textContent = prefs.autoSave ? "Auto-save on" : "Auto-save off";
    const root = $("recent");
    root.replaceChildren();
    if (!entries.length) {
      const p = document.createElement("div");
      p.className = "empty";
      p.textContent = "No prompts yet. Save one above or send a prompt on ChatGPT, Gemini, DeepSeek, Antigravity, or Qwen.";
      root.append(p);
      return;
    }
    entries.slice(0, 5).forEach(entry => {
      const card = document.createElement("div");
      card.className = "entry";
      const text = document.createElement("p");
      text.textContent = entry.text || "";
      const meta = document.createElement("div");
      meta.className = "meta";
      const left = document.createElement("div");
      left.className = "meta-left";
      const pill = document.createElement("span");
      pill.className = "domain-pill";
      pill.textContent = domainOf(entry);
      const date = document.createElement("span");
      date.textContent = new Date(entry.timestamp).toLocaleDateString();
      left.append(pill, date);
      const copy = document.createElement("button");
      copy.className = "icon";
      copy.textContent = "Copy";
      copy.addEventListener("click", () =>
        navigator.clipboard
          .writeText(entry.text || "")
          .then(() => status("Copied to clipboard."), () => status("Could not access clipboard."))
      );
      meta.append(left, copy);
      card.append(text, meta);
      root.append(card);
    });
  });
}

function status(message) {
  $("status").textContent = message;
}

function openDashboard(section = "library") {
  chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html#${section}`) });
  window.close();
}

$("save").addEventListener("click", () => {
  const prompt = $("manualText").value.trim();
  const domain = $("manualDomain").value || "manual";
  if (!prompt) {
    status("Enter a prompt first.");
    return;
  }
  chrome.runtime.sendMessage({ type: "SAVE_PROMPT", source: "manual", prompt, domain }, response => {
    if (chrome.runtime.lastError || !response?.ok) {
      status(response?.reason || chrome.runtime.lastError?.message || "Could not save prompt.");
      return;
    }
    $("manualText").value = "";
    status("Prompt saved.");
    load();
  });
});

$("dashboard").addEventListener("click", () => openDashboard());
$("settings").addEventListener("click", () => openDashboard("settings"));
$("theme").addEventListener("click", () => {
  const order = ["system", "light", "dark"];
  prefs.theme = order[(order.indexOf(prefs.theme) + 1) % order.length];
  chrome.storage.local.set({ [SETTINGS]: prefs }, () => {
    applyTheme();
    status(`Theme: ${prefs.theme}.`);
  });
});
$("export").addEventListener("click", () =>
  chrome.storage.local.get({ [KEY]: [] }, data => {
    const blob = new Blob([JSON.stringify(data[KEY] || [], null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    chrome.downloads.download({ url, filename: "ai-prompt-saver-backup.json", saveAs: true }, () => {
      if (chrome.runtime.lastError) status(chrome.runtime.lastError.message);
      else status("Export started.");
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    });
  })
);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes[KEY] || changes[SETTINGS])) load();
});
load();

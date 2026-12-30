const KEY = "savedPrompts";
const SETTINGS = "settings";
const DEFAULTS = { autoSave: true, theme: "system", maxPrompts: 5000, duplicateWindowMs: 2500 };

const KNOWN_DOMAINS = [
  "chatgpt.com",
  "gemini.google.com",
  "chat.deepseek.com",
  "antigravity.google.com",
  "chat.qwen.ai"
];

const SITE_LABELS = {
  "chatgpt.com": "ChatGPT",
  "gemini.google.com": "Gemini",
  "chat.deepseek.com": "DeepSeek",
  "antigravity.google.com": "Antigravity",
  "chat.qwen.ai": "Qwen",
  manual: "Manual",
  import: "Imported"
};

const $ = id => document.getElementById(id);
let entries = [];
let prefs = { ...DEFAULTS };
let filter = "all";
let domainFilter = "";
let editingId = null;
let toastTimer;

function domainOf(entry) {
  if (entry.domain && typeof entry.domain === "string") {
    return entry.domain.replace(/^www\./, "").toLowerCase();
  }
  if (entry.pageUrl && entry.pageUrl.startsWith("http")) {
    try {
      return new URL(entry.pageUrl).hostname.replace(/^www\./, "").toLowerCase();
    } catch (_) {}
  }
  if (entry.pageUrl === "import") return "import";
  return "manual";
}

function siteLabel(domain) {
  return SITE_LABELS[domain] || domain;
}

function notify(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.add("hidden"), 2600);
}

function applyTheme() {
  const dark =
    prefs.theme === "dark" ||
    (prefs.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.body.dataset.theme = dark ? "dark" : "light";
  $("themeBtn").textContent = `◐ Theme: ${prefs.theme[0].toUpperCase() + prefs.theme.slice(1)}`;
}

function persistEntries() {
  return chrome.storage.local.set({ [KEY]: entries });
}

function refresh() {
  chrome.storage.local.get({ [KEY]: [], [SETTINGS]: DEFAULTS }, data => {
    entries = Array.isArray(data[KEY]) ? data[KEY] : [];
    prefs = { ...DEFAULTS, ...(data[SETTINGS] || {}) };
    applyTheme();
    render();
  });
}

function renderSiteNav(domainCounts) {
  const navRoot = $("siteNav");
  navRoot.replaceChildren();
  const ordered = [...new Set([...KNOWN_DOMAINS, ...Object.keys(domainCounts)])];
  ordered.forEach(dom => {
    const count = domainCounts[dom] || 0;
    if (!KNOWN_DOMAINS.includes(dom) && count === 0) return;
    const btn = document.createElement("button");
    btn.className = `nav${domainFilter === dom ? " active" : ""}`;
    btn.dataset.domain = dom;
    const label = document.createElement("span");
    label.textContent = siteLabel(dom);
    label.title = dom;
    const small = document.createElement("small");
    small.textContent = count;
    btn.append(label, small);
    btn.addEventListener("click", () => {
      domainFilter = domainFilter === dom ? "" : dom;
      $("domainFilter").value = domainFilter;
      render();
    });
    navRoot.append(btn);
  });
}

function render() {
  const fav = entries.filter(e => e.favorite).length;
  const cats = new Set(entries.map(e => (e.category || "Uncategorized").trim()).filter(Boolean));
  const domainCounts = {};
  entries.forEach(e => {
    const d = domainOf(e);
    domainCounts[d] = (domainCounts[d] || 0) + 1;
  });
  const activeSites = Object.keys(domainCounts).filter(d => d !== "manual" && d !== "import").length;

  $("total").textContent = entries.length;
  $("favorites").textContent = fav;
  $("categories").textContent = cats.size;
  $("sitesCount").textContent = activeSites;
  $("allCount").textContent = entries.length;
  $("favCount").textContent = fav;

  renderSiteNav(domainCounts);

  const domSelect = $("domainFilter");
  const prevDom = domainFilter || domSelect.value;
  domSelect.replaceChildren(new Option("All AI sites", ""));
  const allDomains = [...new Set([...KNOWN_DOMAINS, ...Object.keys(domainCounts)])];
  allDomains.forEach(d => {
    if (KNOWN_DOMAINS.includes(d) || domainCounts[d]) {
      domSelect.add(new Option(`${siteLabel(d)} (${d})`, d));
    }
  });
  domSelect.value = allDomains.includes(prevDom) ? prevDom : "";
  domainFilter = domSelect.value;

  const catSelect = $("categoryFilter");
  const selectedCat = catSelect.value;
  catSelect.replaceChildren(new Option("All categories", ""));
  [...cats].sort().forEach(c => catSelect.add(new Option(c, c)));
  catSelect.value = [...cats].includes(selectedCat) ? selectedCat : "";

  const q = $("search").value.trim().toLocaleLowerCase();
  const shown = entries.filter(e => {
    const d = domainOf(e);
    return (
      (filter !== "favorites" || e.favorite) &&
      (!domainFilter || d === domainFilter) &&
      (!catSelect.value || (e.category || "Uncategorized") === catSelect.value) &&
      (!q || [e.text, e.category, d, siteLabel(d), ...(e.tags || [])].join(" ").toLocaleLowerCase().includes(q))
    );
  });

  const sort = $("sort").value;
  shown.sort((a, b) =>
    sort === "oldest"
      ? a.timestamp - b.timestamp
      : sort === "az"
        ? (a.text || "").localeCompare(b.text || "")
        : b.timestamp - a.timestamp
  );

  const grid = $("promptGrid");
  grid.replaceChildren();
  shown.forEach(e => grid.append(makeCard(e)));
  $("empty").classList.toggle("hidden", shown.length !== 0);
  $("resultCount").textContent = `Showing ${shown.length} of ${entries.length} prompts`;

  document.querySelectorAll(".nav[data-filter]").forEach(b =>
    b.classList.toggle("active", !domainFilter && b.dataset.filter === filter)
  );
}

function makeCard(e) {
  const card = document.createElement("article");
  card.className = "prompt-card";
  const head = document.createElement("div");
  head.className = "card-head";

  const badges = document.createElement("div");
  badges.className = "badges";
  const cat = document.createElement("span");
  cat.className = "category";
  cat.textContent = e.category || "Uncategorized";
  const dom = domainOf(e);
  const domBadge = document.createElement("span");
  domBadge.className = "domain-badge";
  domBadge.textContent = dom;
  domBadge.title = siteLabel(dom);
  badges.append(domBadge, cat);

  const star = document.createElement("button");
  star.className = "star";
  star.title = e.favorite ? "Remove favorite" : "Add favorite";
  star.setAttribute("aria-label", star.title);
  star.textContent = e.favorite ? "★" : "☆";
  star.addEventListener("click", () => {
    e.favorite = !e.favorite;
    e.updatedAt = Date.now();
    persistEntries().then(render);
  });
  head.append(badges, star);

  const text = document.createElement("p");
  text.className = "prompt-text";
  text.textContent = e.text || "";
  text.title = e.text || "";

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const info = document.createElement("span");
  const tags = (e.tags || []).map(t => `#${t}`).join(" ");
  info.textContent = `${new Date(e.timestamp).toLocaleDateString()}${tags ? " · " + tags : ""}`;

  const actions = document.createElement("div");
  actions.className = "card-actions";
  [
    ["Copy", () => navigator.clipboard.writeText(e.text || "").then(() => notify("Copied to clipboard."), () => notify("Clipboard access unavailable."))],
    ["Edit", () => openEditor(e)],
    ["Delete", () => deleteEntry(e.id)]
  ].forEach(([label, fn]) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = label;
    b.addEventListener("click", fn);
    actions.append(b);
  });

  meta.append(info, actions);
  card.append(head, text, meta);
  return card;
}

function openEditor(entry = null) {
  editingId = entry?.id || null;
  $("editorTitle").textContent = entry ? "Edit prompt" : "New prompt";
  $("editText").value = entry?.text || "";
  const dom = entry ? domainOf(entry) : (domainFilter || "manual");
  const domSel = $("editDomain");
  if (![...domSel.options].some(o => o.value === dom)) {
    domSel.add(new Option(dom, dom));
  }
  domSel.value = dom;
  $("editCategory").value = entry?.category || "Uncategorized";
  $("editTags").value = (entry?.tags || []).join(", ");
  $("editor").classList.remove("hidden");
  $("editText").focus();
}

function closeEditor() {
  $("editor").classList.add("hidden");
  editingId = null;
}

async function saveEditor() {
  const text = $("editText").value.trim();
  if (!text) {
    notify("Prompt text cannot be empty.");
    return;
  }
  const domain = $("editDomain").value || "manual";
  const category = $("editCategory").value.trim() || "Uncategorized";
  const tags = [...new Set($("editTags").value.split(",").map(t => t.trim()).filter(Boolean))];
  const now = Date.now();
  if (editingId) {
    const item = entries.find(e => e.id === editingId);
    if (item) Object.assign(item, { text, domain, category, tags, updatedAt: now });
  } else {
    entries.unshift({
      id: crypto.randomUUID ? crypto.randomUUID() : `${now}-${Math.random()}`,
      text,
      domain,
      category,
      tags,
      timestamp: now,
      updatedAt: now,
      pageUrl: domain === "manual" ? "manual" : `https://${domain}/`,
      source: "manual",
      favorite: false
    });
  }
  await persistEntries();
  closeEditor();
  render();
  notify("Prompt saved.");
}

async function deleteEntry(id) {
  if (!confirm("Delete this prompt?")) return;
  entries = entries.filter(e => e.id !== id);
  await persistEntries();
  render();
  notify("Prompt deleted.");
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true }, () => {
    if (chrome.runtime.lastError) notify(chrome.runtime.lastError.message);
    else notify("Export started.");
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  });
}

function exportAs(format) {
  if (format === "json") {
    download("ai-prompt-saver-backup.json", JSON.stringify(entries, null, 2), "application/json");
  } else if (format === "md") {
    download(
      "ai-prompt-library.md",
      entries
        .map(
          e =>
            `## ${domainOf(e)} · ${e.category || "Uncategorized"}\n\n${e.text}\n\n${(e.tags || [])
              .map(t => "#" + t)
              .join(" ")}\n`
        )
        .join("\n---\n\n"),
      "text/markdown"
    );
  } else {
    const quote = v => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const rows = [
      ["id", "text", "timestamp", "domain", "category", "tags", "favorite", "source"],
      ...entries.map(e => [
        e.id,
        e.text,
        new Date(e.timestamp).toISOString(),
        domainOf(e),
        e.category,
        (e.tags || []).join(";"),
        !!e.favorite,
        e.source
      ])
    ];
    download("ai-prompt-library.csv", rows.map(r => r.map(quote).join(",")).join("\r\n"), "text/csv");
  }
}

async function importFile(file) {
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error("The backup must contain a JSON array.");
    const seen = new Set(entries.map(e => e.id));
    const incoming = parsed
      .filter(e => e && typeof e.text === "string" && e.text.trim())
      .map(e => {
        const id =
          typeof e.id === "string" && !seen.has(e.id)
            ? e.id
            : crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random()}`;
        seen.add(id);
        const pageUrl = typeof e.pageUrl === "string" ? e.pageUrl : "import";
        const domain =
          typeof e.domain === "string" && e.domain.trim()
            ? e.domain.trim().toLowerCase()
            : domainOf({ pageUrl });
        return {
          id,
          text: e.text,
          timestamp: Number(e.timestamp) || Date.now(),
          updatedAt: Number(e.updatedAt) || Date.now(),
          pageUrl,
          domain,
          source: e.source === "automatic" ? "automatic" : "manual",
          favorite: !!e.favorite,
          tags: Array.isArray(e.tags) ? e.tags.filter(t => typeof t === "string") : [],
          category: typeof e.category === "string" ? e.category : "Uncategorized"
        };
      });
    const existingText = new Set(entries.map(e => e.text));
    const unique = incoming.filter(e => {
      if (existingText.has(e.text)) return false;
      existingText.add(e.text);
      return true;
    });
    const added = unique.length;
    entries = [...unique, ...entries].slice(0, Math.max(100, Number(prefs.maxPrompts) || 5000));
    await persistEntries();
    render();
    notify(`Imported ${added} new prompt${added === 1 ? "" : "s"}.`);
  } catch (err) {
    notify(`Import failed: ${err.message}`);
  } finally {
    $("importFile").value = "";
  }
}

function showSettings(show) {
  $("libraryLayout").classList.toggle("hidden", show);
  $("settingsPanel").classList.toggle("hidden", !show);
  if (show) {
    $("autoSave").checked = !!prefs.autoSave;
    $("themeSelect").value = prefs.theme;
    $("maxPrompts").value = prefs.maxPrompts;
    $("duplicateWindow").value = String(prefs.duplicateWindowMs);
  }
}

document.querySelectorAll(".nav[data-filter]").forEach(b =>
  b.addEventListener("click", () => {
    filter = b.dataset.filter;
    domainFilter = "";
    $("domainFilter").value = "";
    render();
  })
);
$("search").addEventListener("input", render);
$("domainFilter").addEventListener("change", e => {
  domainFilter = e.target.value;
  render();
});
$("categoryFilter").addEventListener("change", render);
$("sort").addEventListener("change", render);
$("newBtn").addEventListener("click", () => openEditor());
$("cancelEdit").addEventListener("click", closeEditor);
$("saveEdit").addEventListener("click", saveEditor);
$("editor").addEventListener("click", e => {
  if (e.target === $("editor")) closeEditor();
});
$("settingsNav").addEventListener("click", () => showSettings(true));
$("backBtn").addEventListener("click", () => showSettings(false));
$("saveSettings").addEventListener("click", async () => {
  const max = Math.min(20000, Math.max(100, Number($("maxPrompts").value) || 5000));
  prefs = {
    autoSave: $("autoSave").checked,
    theme: $("themeSelect").value,
    maxPrompts: max,
    duplicateWindowMs: Number($("duplicateWindow").value)
  };
  await chrome.storage.local.set({ [SETTINGS]: prefs, [KEY]: entries.slice(0, max) });
  entries = entries.slice(0, max);
  applyTheme();
  render();
  notify("Settings saved.");
});
$("clearAll").addEventListener("click", async () => {
  if (!confirm("Permanently delete all saved prompts from this browser? Export a backup first if needed.")) return;
  entries = [];
  await persistEntries();
  render();
  notify("All prompts deleted.");
});
$("themeBtn").addEventListener("click", async () => {
  const order = ["system", "light", "dark"];
  prefs.theme = order[(order.indexOf(prefs.theme) + 1) % order.length];
  await chrome.storage.local.set({ [SETTINGS]: prefs });
  applyTheme();
});
$("exportBtn").addEventListener("click", () => {
  const choice = prompt("Export format: json, csv, or md", "json");
  if (choice && ["json", "csv", "md"].includes(choice.toLowerCase())) exportAs(choice.toLowerCase());
  else if (choice) notify("Choose json, csv, or md.");
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", e => {
  if (e.target.files[0]) importFile(e.target.files[0]);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes[KEY] || changes[SETTINGS])) refresh();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (prefs.theme === "system") applyTheme();
});

refresh();
if (location.hash === "#settings") showSettings(true);

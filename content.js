(() => {
  if (window.__aiPromptSaverInstalled) return;
  window.__aiPromptSaverInstalled = true;

  const SITE_SELECTORS = {
    "chatgpt.com": {
      composers: [
        "#prompt-textarea",
        '[data-testid="prompt-textarea"]',
        'div.ProseMirror[contenteditable="true"]',
        'div[role="textbox"][contenteditable="true"]',
        "textarea"
      ],
      sends: [
        'button[data-testid="send-button"]',
        'button[aria-label*="Send" i]',
        'button[type="submit"]'
      ]
    },
    "gemini.google.com": {
      composers: [
        'rich-textarea .ql-editor[contenteditable="true"]',
        'div.ql-editor[contenteditable="true"]',
        '[role="textbox"][contenteditable="true"]',
        "textarea"
      ],
      sends: [
        "button.send-button",
        ".send-button-container button",
        'button[aria-label*="Send" i]',
        'button[mattooltip*="Send" i]'
      ]
    },
    "chat.deepseek.com": {
      composers: [
        "textarea#chat-input",
        'textarea[placeholder*="DeepSeek" i]',
        '[role="textbox"][contenteditable="true"]',
        "textarea"
      ],
      sends: [
        'button[aria-label*="Send" i]',
        'button[type="submit"]',
        'div[role="button"][aria-disabled="false"]',
        ".ds-icon-button"
      ]
    },
    "antigravity.google.com": {
      composers: [
        "textarea",
        '[role="textbox"][contenteditable="true"]',
        '[contenteditable="true"]',
        '[role="textbox"]'
      ],
      sends: [
        'button[type="submit"]',
        'button[aria-label*="Send" i]',
        'button[title*="Send" i]',
        '[role="button"][aria-label*="Send" i]'
      ]
    },
    "chat.qwen.ai": {
      composers: [
        "textarea#chat-input",
        "textarea",
        '[role="textbox"][contenteditable="true"]',
        '[contenteditable="true"]'
      ],
      sends: [
        "button#send-message-button",
        'button[type="submit"]',
        'button[aria-label*="Send" i]',
        '[role="button"][aria-label*="Send" i]'
      ]
    }
  };

  const DEFAULT_SELECTORS = {
    composers: [
      "#prompt-textarea",
      '[role="textbox"][contenteditable="true"]',
      '[contenteditable="true"]',
      "textarea"
    ],
    sends: [
      'button[data-testid="send-button"]',
      'button[aria-label*="Send" i]',
      'button[type="submit"]',
      '[role="button"][aria-label*="Send" i]'
    ]
  };

  const host = location.hostname.replace(/^www\./, "");
  const config = SITE_SELECTORS[host] || DEFAULT_SELECTORS;
  const COMPOSER = config.composers.join(",");
  const SEND = config.sends.join(",");

  let lastText = "";
  let lastAt = 0;
  let lastDraft = "";
  let lastDraftAt = 0;

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
  }

  function textOf(el) {
    if (!el) return "";
    const raw = "value" in el && typeof el.value === "string"
      ? el.value
      : (el.innerText || el.textContent || "");
    return raw.replace(/\u00a0/g, " ").replace(/\r\n/g, "\n").trim();
  }

  function asElement(node) {
    if (!node) return null;
    return node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  }

  function composerFor(target) {
    const el = asElement(target);
    const direct = el?.closest?.(COMPOSER);
    if (direct && visible(direct)) return direct;

    const active = asElement(document.activeElement)?.closest?.(COMPOSER);
    if (active && visible(active)) return active;

    const all = [...document.querySelectorAll(COMPOSER)].filter(visible);
    const withText = all.filter(node => textOf(node).length > 0);
    return withText.at(-1) || all.at(-1) || null;
  }

  function updateDraft(target) {
    const composer = composerFor(target);
    if (!composer) return;
    const text = textOf(composer);
    if (text) {
      lastDraft = text;
      lastDraftAt = Date.now();
    }
  }

  function sendPrompt(prompt) {
    if (!prompt) return;
    const now = Date.now();
    if (prompt === lastText && now - lastAt < 3000) return;
    lastText = prompt;
    lastAt = now;
    lastDraft = "";
    lastDraftAt = 0;

    chrome.runtime.sendMessage(
      {
        type: "SAVE_PROMPT",
        source: "automatic",
        prompt,
        domain: host,
        pageUrl: location.href
      },
      () => {
        // Accessing lastError prevents an unchecked runtime error during extension reload.
        void chrome.runtime.lastError;
      }
    );
  }

  function capture(target) {
    const composer = composerFor(target);
    let prompt = textOf(composer);
    if (!prompt && lastDraft && Date.now() - lastDraftAt < 5000) {
      prompt = lastDraft;
    }
    sendPrompt(prompt);
  }

  function isSendControl(target) {
    const el = asElement(target);
    if (!el) return false;
    const btn = el.closest(SEND);
    if (!btn || !visible(btn)) return false;
    if (btn.disabled || btn.getAttribute("aria-disabled") === "true") return false;
    // Avoid capturing stop-generating or attachment buttons on generic role="button" matches
    const label = (btn.getAttribute("aria-label") || btn.getAttribute("title") || "").toLowerCase();
    if (label && /(stop|cancel|attach|upload|voice|mic|record|regenerate)/.test(label)) return false;
    return true;
  }

  // Track latest non-empty draft in case the site's framework clears the composer
  // before our send listener reads it.
  window.addEventListener("input", event => updateDraft(event.target), true);
  window.addEventListener("keyup", event => {
    if (event.key !== "Enter") updateDraft(event.target);
  }, true);
  window.addEventListener("compositionend", event => updateDraft(event.target), true);

  // Capture on window in capture phase so we run before site/framework handlers clear the box.
  window.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
    if (asElement(event.target)?.closest?.(COMPOSER)) {
      capture(event.target);
    }
  }, true);

  window.addEventListener("pointerdown", event => {
    if (isSendControl(event.target)) capture(event.target);
  }, true);

  window.addEventListener("click", event => {
    if (isSendControl(event.target)) capture(event.target);
  }, true);

  window.addEventListener("submit", event => {
    if (event.target instanceof HTMLFormElement) {
      const formComposer = event.target.querySelector(COMPOSER);
      if (formComposer) capture(formComposer);
    }
  }, true);
})();

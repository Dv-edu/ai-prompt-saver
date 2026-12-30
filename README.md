# Ai prompt saver

Chrome extension (Manifest V3) to automatically save, organize, search, and categorize your AI prompts locally across multiple AI platforms.

## Supported AI Sites

- `chatgpt.com` (ChatGPT)
- `gemini.google.com` (Gemini)
- `chat.deepseek.com` (DeepSeek)
- `antigravity.google.com` (Antigravity)
- `chat.qwen.ai` (Qwen)

## Features

- **Automatic capture**: Saves prompts when you send them on any supported AI site (via Enter or Send button).
- **Domain categorization**: Prompts are tagged with their source AI site (`chatgpt.com`, `gemini.google.com`, etc.) and can be filtered by site in the dashboard sidebar or toolbar.
- **Manual saving**: Save prompts directly from the extension popup or dashboard and assign an AI site, category, and tags.
- **Full library dashboard**: Search across prompts, sites, categories, and tags; filter by favorites, AI site, or category; sort, edit, copy, and delete.
- **Import / Export**: Back up and restore your library as JSON, or export to CSV and Markdown.
- **Appearance**: Light, Dark, and System (automatic) theme modes.
- **Local-only privacy**: All prompts and settings stay in `chrome.storage.local`. No accounts, analytics, or external servers.

## Install (Unpacked)

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome or a Chromium-based browser.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `ai-prompt-saver` folder (the folder containing `manifest.json`).
5. Refresh any open AI chat tabs.

## Usage

- **Automatic capture** is enabled by default. Send a prompt on ChatGPT, Gemini, DeepSeek, Antigravity, or Qwen using Enter or the Send button.
- Click the extension icon for the quick popup, or click **Open library** to open the full dashboard.
- Use the **AI Sites** sidebar or the site dropdown in the dashboard to view prompts grouped by domain.

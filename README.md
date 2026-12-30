# TapLex

A lightweight Chrome/Edge Manifest V3 browser extension for reading English news articles. Click any English word to instantly view its **meaning**, **part of speech**, **example sentence**, **pronunciation audio**, and **translation** (Khmer by default, with support for additional languages).

## Features

- **Instant Word Lookup:** Double-click a word, highlight a word, or hold `Alt + Click` (works even on clickable news headlines without navigating away).
- **Phrase Translation:** Highlight any multi-word phrase or sentence (up to 500 characters) and click the floating **Translate** pill to see the Khmer translation with Copy & Listen buttons.
- **Rich Dictionary Card:** Shows phonetics, audio pronunciation (with Web Speech fallback), part-of-speech tabs, definitions, and example sentences.
- **Built-in Translation + Accuracy Tools:** Translates English words to **Khmer (ខ្មែរ)** by default with alternative translations (`dt=at`), one-click **Translate sentence in context**, one-click **Translate meaning** on individual definitions, and inline editing for saved word translations.
- **Progressive Rendering:** Dictionary definitions and translations load independently and render as soon as each responds.
- **Saved Vocabulary:** Star words directly from the tooltip to review them later in the toolbar popup.
- **Shadow DOM Isolation:** Tooltip styles never clash with news website CSS.

## Load in Chrome / Edge

1. Build the extension (if not already built):
   ```powershell
   pnpm install
   pnpm build
   ```
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select:
   ```
   C:\Users\User\Documents\TapLex\dist
   ```
5. Open any English news site (e.g., BBC, Reuters, CNN) and **double-click** or **Alt + Click** any word!

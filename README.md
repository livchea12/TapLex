# TapLex

TapLex is a browser extension that helps you read English news. Double-click a word to see its translation and meaning without leaving the page.

It translates to Khmer by default and also supports Vietnamese, Chinese (Simplified), Japanese, French and Spanish. It works in Chrome, Edge and Brave, version 123 or newer.

## What it does

- **Look up a word:** see its translation, pronunciation, definitions and example sentences.
- **Translate a phrase:** highlight up to 500 characters and translate them.
- **See the word in context:** translate the whole sentence it appears in.
- **Save words:** star a word to keep it, then review it or edit its translation in the popup.
- **Choose a theme:** light, dark, or the same as your system.

## Install

You need [Node.js](https://nodejs.org) 20 or newer and [pnpm](https://pnpm.io).

1. Get the code and install its dependencies:

   ```sh
   git clone https://github.com/livchea12/TapLex.git
   cd TapLex
   pnpm install
   ```

2. Copy `.env.example` to `.env`, then replace the example addresses with your own. See [API addresses](#api-addresses).

3. Build the extension:

   ```sh
   pnpm build
   ```

4. Open `chrome://extensions`, `edge://extensions` or `brave://extensions`.
5. Turn on **Developer mode**.
6. Click **Load unpacked** and select the `dist` folder inside the project.

After changing the code or `.env`, run `pnpm build` again, click the reload icon on the TapLex card in the extensions page, and refresh any open tabs.

## Use

TapLex only runs on websites you allow. To turn it on for a site:

1. Open the site and click the TapLex icon in the toolbar.
2. Click **Allow site**, then **Confirm**.
3. Accept the browser's permission request.

Each site is allowed separately, including subdomains: `edition.cnn.com` and `cnn.com` are two sites. To stop TapLex on a site, open the popup there and click **Remove**.

Then, on any allowed page:

| To do this | Do this |
| --- | --- |
| Look up a word | Double-click it |
| Look up a word inside a link | Hold <kbd>Alt</kbd> and click it |
| Translate a phrase | Highlight it, then click **Translate** |
| Save a word | Click the star on the card |
| Move the card | Drag it by its top edge |
| Close the card | Press <kbd>Esc</kbd> or click outside it |

Click the TapLex icon to change the language, the theme or how you look up single words, and to see your allowed sites and saved words.

## API addresses

TapLex gets its results from three web services. Set their addresses in `.env`:

| Variable | Used for | Request sent | Expected response |
| --- | --- | --- | --- |
| `VITE_DICTIONARY_API_URL` | Definitions and pronunciation | `<address>/<word>` | Free Dictionary API format |
| `VITE_TRANSLATE_API_URL` | Translations | `<address>?client=gtx&sl=en&tl=<language>&q=<text>&dt=t&dt=at` | Google Translate array format |
| `VITE_MYMEMORY_API_URL` | Translations, if the first service fails | `<address>?q=<text>&langpair=en\|<language>` | MyMemory format |

These addresses are built into the extension, so anyone who has it can read them. Don't put secret keys in them.

## Privacy

- TapLex can't read a website until you allow it there.
- The words and phrases you look up are sent to the services above. Avoid looking up private text.
- Saved words stay in your browser, up to 500. When you save more, the oldest are removed.
- Settings sync through your browser account if you have sync turned on.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| Nothing happens when you double-click | Check that TapLex is turned on and allowed on this site, then refresh the page. |
| Every word says nothing was found | Check the addresses in `.env`, then build and reload the extension. |
| "TapLex was updated" | Refresh the page. |
| "Too many requests" | Wait a minute, then click **Retry**. |

## Development

| Command | What it does |
| --- | --- |
| `pnpm build` | Checks types and builds the extension into `dist` |
| `pnpm test` | Runs the unit tests |
| `pnpm typecheck` | Checks types only |
| `pnpm icons` | Regenerates the icons |
| `pnpm clean` | Deletes `dist` |

```text
src/
  background/   Handles lookups, saved words, settings and allowed sites
  content/      Finds the word on the page and shows the card
  popup/        Toolbar popup with settings, sites and saved words
  services/     Dictionary, translation, storage and messaging
  config/       Reads the addresses from .env
  styles/       Colours and fonts shared by the card and popup
  types/        Shared types and word clean-up
tests/          Unit tests
public/         Manifest and icons
scripts/        Build and icon scripts
```

## License

[MIT](LICENSE)

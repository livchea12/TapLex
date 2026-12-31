# TapLex

TapLex is a browser extension that helps you read English news. Double-click a word to see its translation and meaning without leaving the page.

It translates to Khmer by default and also supports Vietnamese, Chinese (Simplified), Japanese, French and Spanish. It works in Chrome, Edge and Brave, version 123 or newer.

![TapLex showing the Khmer translation and English meaning of a word in an article](docs/screenshot.png)

## What it does

- **Look up a word:** see its translation, pronunciation, definitions and example sentences.
- **Translate a phrase:** highlight up to 500 characters and translate them.
- **See the word in context:** translate the whole sentence it appears in.
- **Save words:** star a word to keep it, then review it or edit its translation in the popup.
- **Choose a theme:** light, dark, or the same as your system.

## Install

You need [Node.js](https://nodejs.org) 20.19 or newer and [pnpm](https://pnpm.io).

1. Get the code and install its dependencies:

   ```sh
   git clone https://github.com/livchea12/TapLex.git
   cd TapLex
   pnpm install
   ```

2. Copy `.env.example` to `.env`:

   ```sh
   cp .env.example .env
   ```

   **Recommended:** add a Google Translate address to `VITE_TRANSLATE_API_URL` in `.env`. Its translations are usually better, especially for Khmer. See [Better translations](#better-translations).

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
| Look up a word | Double-click it, or highlight it |
| Look up part of a word, like "superior" in "superiority" | Highlight that part |
| Look up a word inside a link | Hold <kbd>Alt</kbd> and click it |
| Translate a phrase | Highlight it, then click **Translate** |
| Save a word | Click the star on the card |
| Move the card | Drag it by its top edge |
| Close the card | Press <kbd>Esc</kbd> or click outside it |

If you highlight a phrase and cut off part of the first or last word, TapLex fixes it for you. If you highlight part of a single word, it looks up that part and offers the whole word too.

Click the TapLex icon to change the language or the theme, and to see your allowed sites and saved words.

<img src="docs/popup.png" alt="The TapLex popup in dark mode, with an allowed site, the language and theme settings, and short instructions" width="340" />

## Accuracy

Definitions and translations come from external services, so TapLex can't guarantee that they're accurate. If a meaning or translation doesn't fit the context, check it in another dictionary or translator.

## API addresses

TapLex gets its results from free web services. Their addresses are set in `.env`:

| Variable | Used for | Request sent | Expected response |
| --- | --- | --- | --- |
| `VITE_DICTIONARY_API_URL` | Definitions and pronunciation | `<address>/<word>` | [Free Dictionary API](https://dictionaryapi.dev) format |
| `VITE_TRANSLATE_API_URL` | Translations, tried first (recommended) | `<address>?client=gtx&sl=en&tl=<language>&q=<text>&dt=t&dt=at` | Google Translate array format |
| `VITE_MYMEMORY_API_URL` | Translations, used when the first one isn't set or fails | `<address>?q=<text>&langpair=en\|<language>` | [MyMemory](https://mymemory.translated.net/doc/spec.php) format |

MyMemory allows [5,000 characters a day](https://mymemory.translated.net/doc/usagelimits.php) for free. Single words use very little of that; long phrases use it up faster.

These addresses are built into the extension, so anyone who has it can read them. Don't put secret keys in them.

### Better translations

TapLex works with MyMemory alone, but Google Translate usually gives better results, especially for Khmer. There are free, unofficial Google Translate addresses that don't need an account or a key:

1. Search the web for "unofficial Google Translate API client=gtx".
2. Copy the address up to the `?`, without the `?` or anything after it.
3. Paste it after `VITE_TRANSLATE_API_URL=` in `.env`.
4. Run `pnpm build` and reload the extension.

Google doesn't support these addresses, so they can be limited, changed or blocked at any time. When that happens, TapLex uses MyMemory instead. Check Google's terms before you use one, especially if you plan to share your build.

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
| The build says an address is missing | Copy the missing line from `.env.example` into `.env`. |
| A translation looks wrong | Add a Google Translate address if you haven't: see [Better translations](#better-translations). You can also save the word, then click **Edit** in the popup to write your own. |
| "TapLex was updated" | Refresh the page. |
| "Too many requests" | Wait a minute, then click **Retry**. |

## Development

| Command | What it does |
| --- | --- |
| `pnpm build` | Checks types and builds the extension into `dist` |
| `pnpm test` | Runs the tests |
| `pnpm lint` | Checks the code for common mistakes |
| `pnpm typecheck` | Checks types only |
| `pnpm icons` | Redraws the icons, only needed when the logo changes |
| `pnpm clean` | Deletes `dist` |

### Automatic checks (CI)

Much of this code is written with AI coding agents. The checks are mainly there for them: agents can break something without noticing, so GitHub runs the linter, the tests and a build on every pull request and every push to `main`. Contributions from people go through the same checks.

You don't need CI to install or use TapLex. If you're an agent, run `pnpm lint`, `pnpm test` and `pnpm build` before you say a change is finished.

```text
src/
  background/   Handles lookups, saved words, settings and allowed sites
  content/      Finds the word on the page and looks it up
    card/       The parts of the card, such as its buttons and dragging
  popup/        Toolbar popup, with one file per tab
  services/     Dictionary, translation, storage and messaging
  config/       Reads the addresses from .env
  ui/           HTML element helpers shared by the card and popup
  styles/       Colours and fonts shared by the card and popup
  text/         Word and phrase clean-up
  types/        Shared types, including every message and its reply
tests/          Tests for the services, card and popup
public/         Manifest and icons
scripts/        Build and icon scripts
```

## Credits

Definitions come from [Wiktionary](https://en.wiktionary.org) through the Free Dictionary API, under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Translations come from Google Translate if you set its address, or from MyMemory.

## License

[MIT](LICENSE)

# www

Bookie's public website: React, React Router, Vite and Tailwind CSS. The dashboard will be another app.

Run it from the repository root:

```sh
bun install
bun run dev:www
```

Then open <http://localhost:3000>. `bun run dev` starts the API with it.

- **Languages.** `/fr` (the default), `/ar` and `/en`. Every text is in `i18n/languages/`, one file per language. A text missing from one of them is a type error. Every component reads them with `useT()` from `@/providers/store/i18n`.
- **Addresses.** They are in `routes.ts`. A new page goes inside the `:lang` route, so it has the texts and the theme.
- **Sections.** The home page is `routes/home.tsx`, with one component per section in `components/sections/`.
- **Theme.** The `ThemeProvider` of `@bookie/ui`, in `routes/language.tsx`, gives every component the locale of the page. It can also set their size and corners.
- **Shared state.** What several sections read or change is in `providers/store/`, and its provider in `providers/`.
- **Links.** The addresses of sign-up, sign-in, contact, privacy and terms go in `components/links.ts`.
- **Screens.** The product screens that can't be used are SVG images, in `public/images/screens/`. They are drawn from the real components in `pictures/screens/`, in each language, for a desktop and for a phone. After a change to one of those screens, to its texts or to `@bookie/ui`, run `bun run pictures` in `apps/www`. It needs Chrome or Edge. Never edit the SVG files or `components/picture-sizes.json` by hand.
- **Skies.** The `sky-*.png` files are pixel art: use them as CSS backgrounds with the `pixels` class, never as an `<img>`, which would blur them.
- **Components.** They come from `@bookie/ui`, one path each: `import { Button } from '@bookie/ui/button'`.
- **Settings.** They come from the `.env` file at the repository root. Only `VITE_*` variables reach the browser.
- **Hosting.** `bun run build` writes the website in `build/client`, and `bun run start` shows the result. The host has to answer `/` and unknown addresses with `index.html`.

The rest is in the [documentation](../../packages/docs/README.md).

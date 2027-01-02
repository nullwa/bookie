# www

Bookie's public website: React, Next.js and Tailwind CSS. The dashboard will be another app.

Run it from the repository root:

```sh
bun install
bun run dev:www
```

Then open <http://localhost:3000>. `bun run dev` starts the API with it.

- **Languages.** `/fr` (the default), `/ar` and `/en`. Every text is in `i18n/languages/`, one file per language. A text missing from one of them is a type error. Every component reads them with `useI18N()` from `@/providers/i18n-provider`.
- **Addresses.** They follow the folders of `app/`. A new page goes inside `app/[lang]/`, so it has the texts and the theme. `/` leads to `/fr`, in `next.config.ts`.
- **Sections.** The home page is `app/[lang]/page.tsx`, with one component per section in `components/sections/` and the pieces they share in `components/shared/`. Each one puts its content in `<Section>`, from `components/shared/section.tsx`, which draws the frame, the badge and the title. Each section used by the page starts with `'use client'`, so everything inside it can use state and `useI18N()`.
- **Components.** Look in `@bookie/ui` first, and only write one that it doesn't have. To fit a dark ground, put the `dark` class or a theme colour on a wrapper instead of restyling the component.
- **Main buttons.** "Create my account" and "Try a booking" are bigger than the others: spread `MAIN_BUTTON`, from `constants/styles.ts`, on the `Button`.
- **Motion.** A `<Section>` arrives when it's scrolled to. The lines of its title and the tiles of its `<Grid>` follow one another. Outside of one, put the ref of `useArrival()` on the element. Use the `ease-soft` curve, and only move or fade things. With reduced motion, they only fade. The four steps of "How it works" follow each other until the visitor picks one. The clouds of the first screen and the blue folds of the last one move all the time, in `styles/main.css`, and stand still with reduced motion.
- **Cards.** Give every card the `framed` class, as `<Tile>` does, so they all answer the pointer the same way: the frame turns blue and the picture grows a little. `--frame` and `--frame-hover` change its colours.
- **Theme.** The `ThemeProvider` of `@bookie/ui`, in `app/[lang]/layout.tsx`, gives every component the locale of the page. It can also set their size and corners.
- **Header and footer.** They're in `app/[lang]/layout.tsx`, so every page has them, the missing one too. The header lies over the top of the page, so leave it room. Its text is white on the home page, over the sky, and dark on the others: give their `<main>` a white ground. Only the home page slides over the footer: on the others it simply follows the content. Their links start with the language, as in `/fr#pricing`, so they work from every page.
- **Style of the code.** A component is an arrow function, `export const Name: FC<Props> = …`, with its props in a `type Props = { … }` above it. Types shared by several files go in `types/`, as `NameType`, and need no import. Styles are in `styles/main.css`.
- **Shared state.** Each provider is in `providers/`, with its context and its hook. Its type and starting values are in `providers/store/`.
- **Links.** The addresses of sign-up, sign-in, contact, privacy and terms go in `constants/links.ts`, with the list of sections in the header and the footer.
- **Logo.** The icon of the tab depends on `APP_ENV`, in `constants/brand.ts`: yellow in development, green in staging, and blue in production. The files are in `public/logo/`. `bun run dev:www` takes `APP_ENV` from `.env`: restart it after a change. The builds set their own: `bun run build` is for production, and `bun run --cwd=apps/www build:stage` for staging.
- **Screens.** The product screens that can't be used are SVG images, in `public/images/screens/`, in each language, for a desktop and for a phone. Their sizes are in `constants/picture-sizes.json`.
- **Photos.** Show them with `next/image`, which sends each screen the size it needs.
- **Skies.** The `sky-*.png` files are pixel art: use them as CSS backgrounds with the `pixels` class, never as an `<img>`, which would blur them.
- **Components.** They come from `@bookie/ui`, one path each: `import { Button } from '@bookie/ui/button'`.
- **Icons.** They come from [Lucide](https://lucide.dev): `import { Check } from 'lucide-react'`.
- **Settings.** They come from the `.env` file at the repository root. Only `NEXT_PUBLIC_*` variables reach the browser.
- **Hosting.** `bun run build` writes the website in `.next`, and `bun run start` serves it. It needs a server that runs Next.js.

The rest is in the [documentation](../../packages/docs/README.md).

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
- **Theme.** The `ThemeProvider` of `@bookie/ui`, in `app/[lang]/layout.tsx`, gives every component the locale of the page. It can also set their size and corners.
- **Style of the code.** A component is an arrow function, `export const Name: FC<Props> = …`, with its props in a `type Props = { … }` above it. Types shared by several files go in `types/`, as `NameType`, and need no import. Styles are in `styles/main.css`.
- **Shared state.** Each provider is in `providers/`, with its context and its hook. Its type and starting values are in `providers/store/`.
- **Links.** The addresses of sign-up, sign-in, contact, privacy and terms go in `constants/links.ts`.
- **Logo.** The icon of the tab depends on `APP_ENV`, in `constants/brand.ts`: yellow in development, green in staging, and blue in production. The files are in `public/logo/`. `APP_ENV` is read during the build: `bun run build` is for production, and `bun run --cwd=apps/www build:stage` for staging.
- **Screens.** The product screens that can't be used are SVG images, in `public/images/screens/`, in each language, for a desktop and for a phone. Their sizes are in `constants/picture-sizes.json`.
- **Photos.** Show them with `next/image`, which sends each screen the size it needs.
- **Skies.** The `sky-*.png` files are pixel art: use them as CSS backgrounds with the `pixels` class, never as an `<img>`, which would blur them.
- **Components.** They come from `@bookie/ui`, one path each: `import { Button } from '@bookie/ui/button'`.
- **Icons.** They come from [Lucide](https://lucide.dev): `import { Check } from 'lucide-react'`.
- **Settings.** They come from the `.env` file at the repository root. Only `NEXT_PUBLIC_*` variables reach the browser.
- **Hosting.** `bun run build` writes the website in `.next`, and `bun run start` serves it. It needs a server that runs Next.js.

The rest is in the [documentation](../../packages/docs/README.md).

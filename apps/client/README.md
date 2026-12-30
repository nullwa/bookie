# client

Bookie's web app: Next.js, React and Tailwind CSS.

Run it from the repository root:

```sh
bun install
bun run dev:client
```

Then open <http://localhost:3000>. `bun run dev` starts the API with it.

- Settings come from the `.env` file at the repository root. Only `NEXT_PUBLIC_*` variables reach the browser.
- Types, Zod schemas and constants shared with the API come from `@bookie/kit`.
- Components come from `@bookie/ui`, one path each: `import { Button } from '@bookie/ui/button'`.

The rest is in the [documentation](../../packages/docs/README.md).

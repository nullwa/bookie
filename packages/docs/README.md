# Bookie documentation

Everything about how Bookie is meant to work: requirements, design and technical decisions.

This folder only holds documentation. It isn't a package: it has no `package.json`, and no app or package imports from it.

## PFE report

[`pfe/`](pfe/README.md) holds the end-of-studies project report for Bookie, one Markdown file per part, linked together: cover and contents, front matter, introduction, project context, requirements, architecture and design, one chapter per sprint, conclusion, references and appendices. Start from its [cover and table of contents](pfe/README.md).

## Knowledge base

The pages below come from Bookie's knowledge base in YouTrack, project BOO.

| # | Page | What it covers |
|---|---|---|
| 1 | [Functional Specification](knowledge-base/01-functional-specification.md) | What Bookie is, its actors (administrator, business owner, client), and its functional and non-functional requirements |
| 2 | [System Design & Architecture](knowledge-base/02-system-design-and-architecture.md) | Use cases UC-01 to UC-06, the domain sketch and the conceptual class diagram |
| 3 | [Authentication System](knowledge-base/03-authentication-system.md) | Authentication and authorization design: flows, tokens, roles and abilities, guards, endpoints, errors |

## Adding a page

1. Add the Markdown file to `knowledge-base/`, numbered after the last one (e.g. `04-booking-engine.md`).
2. Put its images in `knowledge-base/assets/` and link them with a relative path (`assets/...png`).
3. Add a row to the table above.

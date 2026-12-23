# Contributing to Cities Quiz

Thank you for helping improve Cities Quiz. This document explains how to report issues, set up the project, and open a pull request.

By participating, you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- Report bugs
- Suggest features
- Improve documentation
- Fix code or tests
- Correct quiz data in [`public/data/municipalities.json`](public/data/municipalities.json)

Use [GitHub Issues](https://github.com/econanringo/cities-quiz/issues) for bugs, feature requests, quiz data corrections, and questions. Choose the matching issue template and search existing issues first.

Report security vulnerabilities privately. Follow [SECURITY.md](SECURITY.md). Keep those details out of public issues.

## Development setup

You need Node.js 24 and npm.

```bash
git clone https://github.com/econanringo/cities-quiz.git
cd cities-quiz
npm ci
npm start
```

Open [http://localhost:4200/](http://localhost:4200/). Solo play works with this server alone.

Online play also needs the local signaling server:

```bash
npm run signal
npm start
```

To preview the Cloudflare Workers setup, including `/signal`:

```bash
npm run preview
```

More detail is in [README.md](README.md).

## Before you open a pull request

Run the unit tests and a production build:

```bash
npm test
npm run build
```

Add or update tests when you change behavior.

## Code expectations

Match the existing Angular and TypeScript style in this repository:

- Use strict TypeScript. Prefer inferred types. Use `unknown` when a type is uncertain.
- Use standalone components, signals for state, and `computed()` for derived state.
- Use `input()`, `output()`, and `model()` instead of decorator inputs and outputs.
- Use native control flow (`@if`, `@for`, `@switch`).
- Keep components small. Prefer lazy-loaded feature routes.
- Meet WCAG AA. Interactive UI should pass AXE checks, including focus management, contrast, and ARIA where needed.
- Format with the repo Prettier and EditorConfig settings.

[`AGENTS.md`](AGENTS.md) lists the same conventions for coding agents.

## Quiz data

Each entry in [`public/data/municipalities.json`](public/data/municipalities.json) uses this shape:

```json
{
  "id": 1,
  "name": "相生市",
  "readings": ["あいおいし"],
  "prefectures": ["兵庫県"]
}
```

Keep those fields. `id` values should stay unique. `prefectures` is an array so a city that belongs to more than one prefecture can list each one.

This list is for the quiz. Treat it as unofficial entertainment data.

## Pull request flow

1. Fork the repository and create a branch from `main`.
2. Keep the change focused on one bug, feature, or documentation update.
3. Describe why the change is needed and summarize the files you changed.
4. Link related issues.
5. Open the pull request against `main` and fill in the pull request template.

Maintainers review pull requests and may ask for changes before merge.

## Questions

If something in this guide is unclear, open a GitHub Issue and ask.

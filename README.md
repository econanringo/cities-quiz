# Cities Quiz

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Cities Quiz (市クイズ) is a Japanese geography quiz. You identify the prefecture of a Japanese city, either from the city name in solo play or from a city number in an online match.

Play it at [https://cities-quiz.econanringo.com](https://cities-quiz.econanringo.com).

The app UI is in Japanese. Source code: [github.com/econanringo/cities-quiz](https://github.com/econanringo/cities-quiz).

## Features

- **Solo play.** Cities from [`public/data/municipalities.json`](public/data/municipalities.json) are shuffled and asked one by one. Type the prefecture name. A trailing 都, 府, or 県 is optional. The result screen shows score and accuracy.
- **Online rooms.** The host creates a room and shares a 6-character code or invite URL. Two or more players can join. The host sets the number of questions (5, 10, 15, 20, or 30) and an optional answer time limit (1–120 seconds, or unlimited). On each round, the player whose turn it is picks a city by number. Other players answer with the prefecture. A wrong answer passes the chance to the next player.
- **No accounts.** Online play only asks for a display name.

The quiz list currently contains 790 cities. It is for entertainment. Treat the list as unofficial quiz data.

## Requirements

- [Node.js](https://nodejs.org/) 24
- npm (this repo uses npm; see `packageManager` in [`package.json`](package.json))

## Local development

```bash
git clone https://github.com/econanringo/cities-quiz.git
cd cities-quiz
npm ci
npm start
```

Open [http://localhost:4200/](http://localhost:4200/). Solo play works with this server alone.

If your clone still points at the former `municipality-quiz` remote, GitHub redirects it to `cities-quiz`.

### Online play on localhost

Online matches use WebRTC. During `ng serve`, signaling runs as a separate process. Start both:

```bash
npm run signal
npm start
```

The signaling server listens on `ws://localhost:4001/signal`. Override the port with `SIGNAL_PORT` if needed. Create a room, share the code, then start the match after another player joins.

### Preview the Cloudflare setup

```bash
npm run preview
```

This builds the app and runs `wrangler dev`. The app and `/signal` are served together. On Cloudflare, each room is handled by a Durable Object.

## Tests and production build

```bash
npm test
npm run build
```

Unit tests use [Vitest](https://vitest.dev/). The production build writes artifacts to `dist/`.

## Architecture

- [Angular](https://angular.dev/) 22 with server-side rendering
- Angular Material for the UI
- Solo answers stay in the browser
- Online match state is synchronized over WebRTC data channels; the host is authoritative. If a direct connection cannot be opened, the same match messages are relayed through signaling
- Signaling uses WebSocket locally and Cloudflare Durable Objects in production
- The production site is deployed to Cloudflare Workers

## Deploy

Pushes to `main` build the app and deploy it to Cloudflare Workers. Maintainers must add these repository secrets before the workflow can authenticate:

- `CLOUDFLARE_API_TOKEN`: an API token with the Edit Cloudflare Workers permission, scoped to this account
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID

Create the token from the [Account API tokens](https://dash.cloudflare.com/profile/api-tokens) page. Keep tokens out of the repository.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

Report security issues privately as described in [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [MIT License](LICENSE).

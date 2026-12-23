# Security Policy

## Supported versions

Security fixes are applied to the current `main` branch and to the production site at [https://cities-quiz.econanringo.com](https://cities-quiz.econanringo.com).

## Reporting a vulnerability

Report security issues privately. Do not open a public GitHub Issue, pull request, or discussion for a vulnerability. Do not post exploit details in public channels.

Use one of these channels:

- [GitHub private vulnerability reporting](https://github.com/econanringo/cities-quiz/security/advisories/new)
- Email: [security@econanringo.com](mailto:security@econanringo.com)

Include as much of the following as you can:

- Affected URL, page, or commit
- Impact (what an attacker could do)
- High-level reproduction steps
- Browser or environment, if relevant

You should receive an acknowledgement after the report is received. The maintainer will investigate, prepare a fix on `main`, and coordinate disclosure after a fix is available.

Please give the maintainer a reasonable amount of time to address the issue before any public disclosure.

## Scope

In scope:

- This repository
- The hosted Cities Quiz app, including pages, static assets, and quiz data served by the app
- Online room signaling (`/signal`)
- Room join and lobby behavior
- WebRTC match setup used by the app

Out of scope:

- Vulnerabilities in Cloudflare, Google, or other third-party services, unless this project misconfigures them
- Social engineering of players or the maintainer
- Denial-of-service testing against the production site
- Findings that require physical access to a player's device
- Reports that only show missing optional security headers without a demonstrated impact

## Secrets

Do not commit secrets. Files matching `.env*` and `.dev.vars*` are gitignored, except example files named `.env.example` and `.dev.vars.example`.

Cloudflare credentials belong in GitHub Actions secrets (`CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`) or in a local untracked env file. If a token is leaked, rotate it immediately and report the leak to [security@econanringo.com](mailto:security@econanringo.com).

## Safe harbor

Good-faith research that follows this policy, avoids privacy violations and service disruption, and reports issues privately is welcome. The maintainer will not pursue action against researchers who stay within this policy.

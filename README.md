# MunicipalityQuiz

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.2.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Online match

Online play uses WebRTC. Signaling runs separately during `ng serve`:

```bash
npm run signal
ng serve
```

The signaling server listens on `ws://localhost:4001/signal`. Create a room, share the room code, then start the match after another player joins.

On Cloudflare, the same `/signal` path is handled by a Durable Object for each room. After `npm run build`, `npx wrangler dev` serves the app and signaling together.

## Deploy

Pushes to `main` build the app and deploy it to Cloudflare Workers. Add these repository secrets before the workflow can authenticate:

- `CLOUDFLARE_API_TOKEN`: an API token with the Edit Cloudflare Workers permission, scoped to this account
- `CLOUDFLARE_ACCOUNT_ID`: the Cloudflare account ID

Create the token from the [Account API tokens](https://dash.cloudflare.com/profile/api-tokens) page. Do not commit the token.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

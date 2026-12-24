import { AngularAppEngine, createRequestHandler } from '@angular/ssr';

const angularApp = new AngularAppEngine({
	// localhost is safe here so SSR can run in local development;
	// Cloudflare will not present localhost as the production host.
	allowedHosts: ['localhost', '127.0.0.1', 'cities-quiz.econanringo.com'],
});

/**
 * This is a request handler used by the Angular CLI (dev-server and during build).
 */
export const reqHandler = createRequestHandler(async (req) => {
	const res = await angularApp.handle(req);

	return res ?? new Response('Page not found.', { status: 404 });
});

export default { fetch: reqHandler };
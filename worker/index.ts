import angularApp from '../dist/server/server.mjs';
import { isValidRoomCode, normalizeRoomCode } from '../src/app/online/room-code';
import { attachIssueContext } from './issue-context';

export { QuizRoom } from './quiz-room';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = url.pathname === '/signal'
      ? normalizeRoomCode(url.searchParams.get('room') ?? '')
      : '';

    attachIssueContext({
      'url.path': url.pathname,
      'room.code': isValidRoomCode(roomCode) ? roomCode : undefined
    });

    if (url.pathname === '/signal') {
      return routeSignal(request, env, url);
    }

    const response = await angularApp.fetch(request);
    return response ?? new Response('Page not found.', { status: 404 });
  }
} satisfies ExportedHandler<Env>;

function routeSignal(request: Request, env: Env, url: URL): Promise<Response> | Response {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('WebSocket が必要です。', { status: 426 });
  }

  const roomCode = normalizeRoomCode(url.searchParams.get('room') ?? '');
  if (!isValidRoomCode(roomCode)) {
    return new Response('ルームコードが不正です。', { status: 400 });
  }

  return env.QUIZ_ROOM.getByName(roomCode).fetch(request);
}

import { IncomingMessage } from 'node:http';
import { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import { parseClientSignalMessage, ServerSignalMessage } from '../app/models/signal-protocol';
import { SignalingHub } from './hub';

export function attachSignaling(server: {
  on(event: 'upgrade', listener: (request: IncomingMessage, socket: Duplex, head: Buffer) => void): void;
}): SignalingHub {
  const hub = new SignalingHub();
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const host = request.headers.host ?? 'localhost';
    const url = new URL(request.url ?? '/', `http://${host}`);

    if (url.pathname !== '/signal') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, ws => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (socket: WebSocket) => {
    const peer = hub.createPeer(message => sendJson(socket, message));

    socket.on('message', raw => {
      const parsed = parseJson(raw.toString());
      const message = parseClientSignalMessage(parsed);
      if (!message) {
        sendJson(socket, { type: 'error', message: '不正なメッセージです。' });
        return;
      }
      hub.handle(peer, message);
    });

    socket.on('close', () => {
      hub.disconnect(peer);
    });
  });

  return hub;
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function sendJson(socket: WebSocket, message: ServerSignalMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message));
  }
}

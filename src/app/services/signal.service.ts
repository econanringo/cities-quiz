import { Service, signal } from '@angular/core';
import {
  ClientSignalMessage,
  ServerSignalMessage
} from '../models/signal-protocol';
import { signalingUrl } from '../online/signaling-url';

@Service()
export class SignalService {
  readonly connected = signal(false);
  readonly lastError = signal('');

  private socket: WebSocket | null = null;
  private readonly listeners = new Set<(message: ServerSignalMessage) => void>();

  connect(roomCode: string): Promise<void> {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }

    this.disconnect();
    this.lastError.set('');

    return new Promise((resolve, reject) => {
      const socket = new WebSocket(signalingUrl(roomCode));
      this.socket = socket;

      socket.addEventListener('open', () => {
        this.connected.set(true);
        resolve();
      });

      socket.addEventListener('message', event => {
        const parsed = parseJson(String(event.data));
        if (!isServerSignalMessage(parsed)) {
          return;
        }
        if (parsed.type === 'error') {
          this.lastError.set(parsed.message);
        }
        for (const listener of this.listeners) {
          listener(parsed);
        }
      });

      socket.addEventListener('close', () => {
        this.connected.set(false);
      });

      socket.addEventListener('error', () => {
        this.lastError.set('シグナリングサーバーに接続できません。');
        reject(new Error('シグナリングサーバーに接続できません。'));
      });
    });
  }

  subscribe(listener: (message: ServerSignalMessage) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  send(message: ClientSignalMessage): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      this.lastError.set('シグナリングサーバーに接続していません。');
      return;
    }
    this.socket.send(JSON.stringify(message));
  }

  disconnect(): void {
    this.socket?.close();
    this.socket = null;
    this.connected.set(false);
  }
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isServerSignalMessage(value: unknown): value is ServerSignalMessage {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return false;
  }

  const type = (value as { type: unknown }).type;
  return type === 'created' ||
    type === 'joined' ||
    type === 'peer-joined' ||
    type === 'peer-left' ||
    type === 'started' ||
    type === 'signal' ||
    type === 'relay' ||
    type === 'host-left' ||
    type === 'error';
}

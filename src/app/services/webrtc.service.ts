import { Service, signal } from '@angular/core';
import { SignalPayload } from '../models/signal-protocol';
import { DataChannelMessage, parseDataChannelMessage } from '../models/match-protocol';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' }
];

@Service()
export class WebrtcService {
  readonly failedPeerIds = signal<string[]>([]);

  private readonly connections = new Map<string, RTCPeerConnection>();
  private readonly channels = new Map<string, RTCDataChannel>();
  private readonly pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private readonly openWaiters = new Map<string, Array<() => void>>();

  onSignal: ((to: string, data: SignalPayload) => void) | null = null;
  onMessage: ((from: string, message: DataChannelMessage) => void) | null = null;
  onChannelOpen: ((peerId: string) => void) | null = null;

  async createOffer(peerId: string): Promise<void> {
    const connection = this.ensureConnection(peerId);
    const channel = connection.createDataChannel('match');
    this.bindChannel(peerId, channel);

    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    this.onSignal?.(peerId, {
      type: 'offer',
      sdp: offer.sdp
    });
  }

  async handleSignal(from: string, data: SignalPayload): Promise<void> {
    const connection = this.ensureConnection(from);

    if (isSessionDescription(data)) {
      await connection.setRemoteDescription(data);
      await this.flushIce(from);

      if (data.type === 'offer') {
        const answer = await connection.createAnswer();
        await connection.setLocalDescription(answer);
        this.onSignal?.(from, {
          type: 'answer',
          sdp: answer.sdp
        });
      }
      return;
    }

    if (!connection.remoteDescription) {
      const queued = this.pendingIce.get(from) ?? [];
      queued.push(data);
      this.pendingIce.set(from, queued);
      return;
    }

    await connection.addIceCandidate(data);
  }

  send(peerId: string, message: DataChannelMessage): void {
    const channel = this.channels.get(peerId);
    if (channel?.readyState === 'open') {
      channel.send(JSON.stringify(message));
    }
  }

  broadcast(message: DataChannelMessage): void {
    for (const peerId of this.channels.keys()) {
      this.send(peerId, message);
    }
  }

  isOpen(peerId: string): boolean {
    return this.channels.get(peerId)?.readyState === 'open';
  }

  waitUntilOpen(peerId: string, timeoutMs = 10000): Promise<void> {
    if (this.isOpen(peerId)) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new Error('WebRTC 接続がタイムアウトしました。'));
      }, timeoutMs);

      const waiters = this.openWaiters.get(peerId) ?? [];
      waiters.push(() => {
        window.clearTimeout(timer);
        resolve();
      });
      this.openWaiters.set(peerId, waiters);
    });
  }

  closePeer(peerId: string): void {
    this.channels.get(peerId)?.close();
    this.connections.get(peerId)?.close();
    this.channels.delete(peerId);
    this.connections.delete(peerId);
    this.pendingIce.delete(peerId);
    this.openWaiters.delete(peerId);
  }

  closeAll(): void {
    for (const peerId of [...this.connections.keys()]) {
      this.closePeer(peerId);
    }
    this.failedPeerIds.set([]);
  }

  private ensureConnection(peerId: string): RTCPeerConnection {
    const existing = this.connections.get(peerId);
    if (existing) {
      return existing;
    }

    const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.connections.set(peerId, connection);

    connection.addEventListener('icecandidate', event => {
      if (!event.candidate) {
        return;
      }
      this.onSignal?.(peerId, event.candidate.toJSON());
    });

    connection.addEventListener('datachannel', event => {
      this.bindChannel(peerId, event.channel);
    });

    connection.addEventListener('connectionstatechange', () => {
      if (connection.connectionState === 'failed') {
        this.failedPeerIds.update(ids =>
          ids.includes(peerId) ? ids : [...ids, peerId]
        );
      }
    });

    return connection;
  }

  private bindChannel(peerId: string, channel: RTCDataChannel): void {
    this.channels.set(peerId, channel);

    channel.addEventListener('open', () => {
      this.onChannelOpen?.(peerId);
      const waiters = this.openWaiters.get(peerId) ?? [];
      this.openWaiters.delete(peerId);
      for (const waiter of waiters) {
        waiter();
      }
    });

    channel.addEventListener('message', event => {
      const parsed = parseJson(String(event.data));
      const message = parseDataChannelMessage(parsed);
      if (message) {
        this.onMessage?.(peerId, message);
      }
    });
  }

  private async flushIce(peerId: string): Promise<void> {
    const connection = this.connections.get(peerId);
    const queued = this.pendingIce.get(peerId) ?? [];
    this.pendingIce.delete(peerId);
    if (!connection) {
      return;
    }

    for (const candidate of queued) {
      await connection.addIceCandidate(candidate);
    }
  }
}

function isSessionDescription(data: SignalPayload): data is RTCSessionDescriptionInit {
  return 'type' in data && (
    data.type === 'offer' ||
    data.type === 'answer' ||
    data.type === 'pranswer' ||
    data.type === 'rollback'
  );
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

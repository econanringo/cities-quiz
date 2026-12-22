import { Service, computed, inject, signal } from '@angular/core';
import { Municipality } from '../models/municipality';
import { RoomPlayer, ServerSignalMessage, SignalPayload } from '../models/signal-protocol';
import { DataChannelMessage } from '../models/match-protocol';
import {
  MatchState,
  continueMatch,
  createMatchState,
  disconnectPlayer,
  pickMunicipality,
  submitMatchAnswer
} from '../online/match-engine';
import {
  ROOM_CODE_TAKEN,
  createRoomCode,
  isValidRoomCode,
  normalizeRoomCode
} from '../online/room-code';
import { MunicipalityService } from './municipality.service';
import { SignalService } from './signal.service';
import { WebrtcService } from './webrtc.service';

export type SessionPhase = 'idle' | 'lobby' | 'connecting' | 'playing' | 'ended';

@Service()
export class MatchService {
  readonly phase = signal<SessionPhase>('idle');
  readonly roomCode = signal('');
  readonly questionCount = signal(10);
  readonly localPlayerId = signal('');
  readonly hostId = signal('');
  readonly players = signal<RoomPlayer[]>([]);
  readonly match = signal<MatchState | null>(null);
  readonly error = signal('');
  readonly hostLeft = signal(false);
  readonly municipalityCount = signal(0);

  readonly isHost = computed(() =>
    this.localPlayerId() !== '' && this.localPlayerId() === this.hostId()
  );

  readonly localPlayer = computed(() =>
    this.players().find(player => player.id === this.localPlayerId()) ?? null
  );

  private readonly signal = inject(SignalService);
  private readonly webrtc = inject(WebrtcService);
  private readonly municipalities = inject(MunicipalityService);

  private municipalityMap = new Map<number, Municipality>();
  private unsubscribe: (() => void) | null = null;
  private readonly connectedGuests = new Set<string>();

  constructor() {
    this.webrtc.onSignal = (to, data) => {
      this.signal.send({ type: 'signal', to, data });
    };
    this.webrtc.onMessage = (from, message) => {
      this.handleDataMessage(from, message);
    };
    this.webrtc.onChannelOpen = peerId => {
      this.connectedGuests.add(peerId);
      const state = this.match();
      if (this.isHost() && state) {
        this.webrtc.send(peerId, { type: 'state', state });
      }
    };
  }

  async createRoom(name: string, questionCount: number): Promise<void> {
    let lastError = 'ルームを作成できませんでした。';

    for (let attempt = 0; attempt < 8; attempt++) {
      const roomCode = createRoomCode();
      try {
        await this.prepareSession(roomCode);
        this.signal.send({ type: 'create', name, questionCount, roomCode });
        await this.waitForLobby();
        return;
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
        if (lastError !== ROOM_CODE_TAKEN) {
          throw error instanceof Error ? error : new Error(lastError);
        }
      }
    }

    throw new Error(lastError);
  }

  async joinRoom(name: string, roomCode: string): Promise<void> {
    const normalized = normalizeRoomCode(roomCode);
    if (!isValidRoomCode(normalized)) {
      throw new Error('ルームコードが不正です。');
    }

    await this.prepareSession(normalized);
    this.signal.send({ type: 'join', name, roomCode: normalized });
    await this.waitForLobby();
  }

  async startMatch(): Promise<void> {
    if (!this.isHost()) {
      this.error.set('試合を開始できるのはホストだけです。');
      return;
    }

    if (this.players().length < 2) {
      this.error.set('開始するには 2 人以上必要です。');
      return;
    }

    this.phase.set('connecting');
    this.error.set('');

    try {
      await Promise.all(
        this.players()
          .filter(player => player.id !== this.localPlayerId())
          .map(player => this.webrtc.waitUntilOpen(player.id))
      );
    } catch {
      this.phase.set('lobby');
      this.error.set('WebRTC 接続に失敗しました。ネットワーク環境を確認してください。');
      return;
    }

    this.signal.send({ type: 'start' });
  }

  pick(municipalityId: number): void {
    if (this.isHost()) {
      this.applyHostAction(() =>
        pickMunicipality(
          this.requireMatch(),
          this.localPlayerId(),
          municipalityId,
          id => this.municipalityMap.get(id)
        )
      );
      return;
    }

    this.webrtc.send(this.hostId(), { type: 'pick', municipalityId });
  }

  answer(text: string): void {
    if (this.isHost()) {
      this.applyHostAction(() =>
        submitMatchAnswer(this.requireMatch(), this.localPlayerId(), text)
      );
      return;
    }

    this.webrtc.send(this.hostId(), { type: 'answer', text });
  }

  continueRound(): void {
    if (!this.isHost()) {
      return;
    }

    this.applyHostAction(() => continueMatch(this.requireMatch()));
  }

  leave(): void {
    this.webrtc.closeAll();
    this.signal.disconnect();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.connectedGuests.clear();
    this.phase.set('idle');
    this.roomCode.set('');
    this.localPlayerId.set('');
    this.hostId.set('');
    this.players.set([]);
    this.match.set(null);
    this.error.set('');
    this.hostLeft.set(false);
  }

  private async prepareSession(roomCode: string): Promise<void> {
    this.leave();
    this.error.set('');
    this.hostLeft.set(false);
    await this.loadMunicipalities();
    this.unsubscribe = this.signal.subscribe(message => {
      void this.handleSignalMessage(message);
    });
    await this.signal.connect(roomCode);
  }

  private async loadMunicipalities(): Promise<void> {
    if (this.municipalityMap.size > 0) {
      return;
    }

    const list = await new Promise<Municipality[]>((resolve, reject) => {
      this.municipalities.getAll().subscribe({ next: resolve, error: reject });
    });
    this.municipalityMap = new Map(list.map(item => [item.id, item]));
    this.municipalityCount.set(list.length);
  }

  private waitForLobby(): Promise<void> {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      const timer = window.setInterval(() => {
        if (this.phase() === 'lobby') {
          window.clearInterval(timer);
          resolve();
          return;
        }

        if (this.error() || Date.now() - started > 8000) {
          window.clearInterval(timer);
          reject(new Error(this.error() || 'ルームへの接続に失敗しました。'));
        }
      }, 50);
    });
  }

  private async handleSignalMessage(message: ServerSignalMessage): Promise<void> {
    switch (message.type) {
      case 'created':
        this.localPlayerId.set(message.peerId);
        this.hostId.set(message.peerId);
        this.roomCode.set(message.roomCode);
        this.players.set(message.players);
        this.questionCount.set(message.questionCount);
        this.phase.set('lobby');
        return;
      case 'joined':
        this.localPlayerId.set(message.peerId);
        this.hostId.set(message.hostId);
        this.roomCode.set(message.roomCode);
        this.players.set(message.players);
        this.questionCount.set(message.questionCount);
        this.phase.set('lobby');
        return;
      case 'peer-joined':
        this.players.set(message.players);
        if (this.isHost()) {
          try {
            await this.webrtc.createOffer(message.peer.id);
          } catch {
            this.error.set('相手との WebRTC 接続を開始できませんでした。');
          }
        }
        return;
      case 'peer-left':
        this.players.set(message.players);
        this.webrtc.closePeer(message.peerId);
        this.connectedGuests.delete(message.peerId);
        if (this.isHost() && this.match()) {
          this.publish(disconnectPlayer(this.requireMatch(), message.peerId));
        }
        return;
      case 'started':
        await this.beginMatch();
        return;
      case 'signal':
        await this.handleRemoteSignal(message.from, message.data);
        return;
      case 'host-left':
        this.hostLeft.set(true);
        this.phase.set('ended');
        this.error.set('ホストが切断したため、試合を終了しました。');
        this.webrtc.closeAll();
        return;
      case 'error':
        this.error.set(message.message);
        return;
    }
  }

  private async handleRemoteSignal(from: string, data: SignalPayload): Promise<void> {
    try {
      await this.webrtc.handleSignal(from, data);
    } catch {
      this.error.set('WebRTC の接続処理に失敗しました。');
    }
  }

  private async beginMatch(): Promise<void> {
    if (!this.isHost()) {
      this.phase.set('connecting');
      try {
        await this.webrtc.waitUntilOpen(this.hostId());
        this.phase.set('playing');
      } catch {
        this.phase.set('ended');
        this.error.set('ホストとの WebRTC 接続に失敗しました。');
      }
      return;
    }

    const state = createMatchState(this.players(), this.questionCount());
    this.publish(state);
    this.phase.set('playing');
  }

  private handleDataMessage(from: string, message: DataChannelMessage): void {
    if (!this.isHost()) {
      if (message.type === 'state') {
        this.match.set(message.state);
        this.phase.set(message.state.phase === 'finished' ? 'ended' : 'playing');
      }
      if (message.type === 'error') {
        this.error.set(message.message);
      }
      return;
    }

    if (message.type === 'pick') {
      this.applyHostAction(() =>
        pickMunicipality(
          this.requireMatch(),
          from,
          message.municipalityId,
          id => this.municipalityMap.get(id)
        ),
        from
      );
      return;
    }

    if (message.type === 'answer') {
      this.applyHostAction(
        () => submitMatchAnswer(this.requireMatch(), from, message.text),
        from
      );
    }
  }

  private applyHostAction(
    action: () => { state: MatchState; error?: string },
    replyTo?: string
  ): void {
    if (!this.match()) {
      return;
    }

    const result = action();
    if (result.error) {
      this.error.set(result.error);
      if (replyTo) {
        this.webrtc.send(replyTo, { type: 'error', message: result.error });
      }
      return;
    }

    this.error.set('');
    this.publish(result.state);
  }

  private publish(state: MatchState): void {
    this.match.set(state);
    this.phase.set(state.phase === 'finished' ? 'ended' : 'playing');
    this.webrtc.broadcast({ type: 'state', state });
  }

  private requireMatch(): MatchState {
    const state = this.match();
    if (!state) {
      throw new Error('試合が開始されていません。');
    }
    return state;
  }
}

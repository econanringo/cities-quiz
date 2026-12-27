import { Service, computed, inject, signal } from '@angular/core';
import { Municipality } from '../models/municipality';
import { RoomPlayer, ServerSignalMessage, SignalPayload } from '../models/signal-protocol';
import { DataChannelMessage, parseDataChannelMessage } from '../models/match-protocol';
import {
  MatchState,
  continueMatch,
  createMatchState,
  disconnectPlayer,
  pickMunicipality,
  submitMatchAnswer,
  timeoutMatchAnswer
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
  readonly answerTimeLimitSeconds = signal(0);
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
  private answerTimerId: number | null = null;
  private signalQueue = Promise.resolve();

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
        this.sendToPeer(peerId, { type: 'state', state: this.withRemainingTime(state) });
      }
    };
  }

  async createRoom(
    name: string,
    questionCount: number,
    answerTimeLimitSeconds: number
  ): Promise<void> {
    let lastError = 'ルームを作成できませんでした。';

    for (let attempt = 0; attempt < 8; attempt++) {
      const roomCode = createRoomCode();
      try {
        await this.prepareSession(roomCode);
        this.signal.send({
          type: 'create',
          name,
          questionCount,
          answerTimeLimitSeconds,
          roomCode
        });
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

    await Promise.all(
      this.players()
        .filter(player => player.id !== this.localPlayerId())
        .map(async player => {
          if (this.webrtc.isOpen(player.id)) {
            return;
          }

          try {
            await this.webrtc.waitUntilOpen(player.id, 3000);
          } catch {
            // Direct WebRTC failed; match traffic will use the signaling relay.
          }
        })
    );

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

    this.sendToPeer(this.hostId(), { type: 'pick', municipalityId });
  }

  answer(text: string): void {
    if (this.isHost()) {
      if (this.hasAnswerDeadlinePassed()) {
        this.handleAnswerTimeout();
        return;
      }

      this.applyHostAction(() =>
        submitMatchAnswer(this.requireMatch(), this.localPlayerId(), text)
      );
      return;
    }

    this.sendToPeer(this.hostId(), { type: 'answer', text });
  }

  continueRound(): void {
    if (!this.isHost()) {
      return;
    }

    this.applyHostAction(() => continueMatch(this.requireMatch()));
  }

  leave(): void {
    this.clearAnswerTimer();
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
    this.signalQueue = Promise.resolve();
    this.unsubscribe = this.signal.subscribe(message => {
      this.signalQueue = this.signalQueue
        .then(() => this.handleSignalMessage(message))
        .catch(() => {
          this.error.set('対戦の通信処理に失敗しました。');
        });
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
        this.answerTimeLimitSeconds.set(message.answerTimeLimitSeconds);
        this.phase.set('lobby');
        return;
      case 'joined':
        this.localPlayerId.set(message.peerId);
        this.hostId.set(message.hostId);
        this.roomCode.set(message.roomCode);
        this.players.set(message.players);
        this.questionCount.set(message.questionCount);
        this.answerTimeLimitSeconds.set(message.answerTimeLimitSeconds);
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
      case 'relay': {
        const relayed = parseDataChannelMessage(message.data);
        if (relayed) {
          this.handleDataMessage(message.from, relayed);
        }
        return;
      }
      case 'host-left':
        this.hostLeft.set(true);
        this.phase.set('ended');
        this.error.set('ホストが切断したため、試合を終了しました。');
        this.webrtc.closeAll();
        this.clearAnswerTimer();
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
        await this.webrtc.waitUntilOpen(this.hostId(), 3000);
      } catch {
        // Direct WebRTC failed; wait for match state over the signaling relay.
      }
      if (this.phase() === 'connecting') {
        this.phase.set('playing');
      }
      return;
    }

    const state = createMatchState(
      this.players(),
      this.questionCount(),
      this.answerTimeLimitSeconds()
    );
    this.publish(state);
    this.phase.set('playing');
  }

  private handleDataMessage(from: string, message: DataChannelMessage): void {
    if (!this.isHost()) {
      if (message.type === 'state') {
        this.match.set(message.state);
        this.phase.set(message.state.phase === 'finished' ? 'ended' : 'playing');
        this.answerTimeLimitSeconds.set(message.state.answerTimeLimitSeconds);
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
      if (this.hasAnswerDeadlinePassed()) {
        this.handleAnswerTimeout();
        return;
      }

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
        this.sendToPeer(replyTo, { type: 'error', message: result.error });
      }
      return;
    }

    this.error.set('');
    this.publish(result.state);
  }

  private publish(state: MatchState): void {
    const published = this.withAnswerClock(this.match(), state);
    this.match.set(published);
    this.phase.set(published.phase === 'finished' ? 'ended' : 'playing');
    this.broadcastMatch({ type: 'state', state: published });
    this.syncAnswerTimer(published);
  }

  private sendToPeer(peerId: string, message: DataChannelMessage): void {
    if (this.webrtc.isOpen(peerId)) {
      this.webrtc.send(peerId, message);
      return;
    }

    this.signal.send({
      type: 'relay',
      to: peerId,
      data: message
    });
  }

  private broadcastMatch(message: DataChannelMessage): void {
    for (const player of this.players()) {
      if (player.id !== this.localPlayerId()) {
        this.sendToPeer(player.id, message);
      }
    }
  }

  private withAnswerClock(previous: MatchState | null, next: MatchState): MatchState {
    if (
      next.phase !== 'answering' ||
      next.answerTimeLimitSeconds <= 0 ||
      !next.answererId
    ) {
      return {
        ...next,
        answerDeadlineAt: null,
        answerRemainingMs: null
      };
    }

    const answererChanged =
      previous?.phase !== 'answering' ||
      previous.answererId !== next.answererId ||
      previous.answerDeadlineAt == null;
    const deadline = answererChanged
      ? Date.now() + next.answerTimeLimitSeconds * 1000
      : previous.answerDeadlineAt ?? Date.now();

    return this.withRemainingTime({
      ...next,
      answerDeadlineAt: deadline
    });
  }

  private withRemainingTime(state: MatchState): MatchState {
    if (state.answerDeadlineAt == null) {
      return {
        ...state,
        answerRemainingMs: null
      };
    }

    return {
      ...state,
      answerRemainingMs: Math.max(0, state.answerDeadlineAt - Date.now())
    };
  }

  private syncAnswerTimer(state: MatchState): void {
    this.clearAnswerTimer();
    if (!this.isHost() || state.phase !== 'answering' || state.answerDeadlineAt == null) {
      return;
    }

    const delay = Math.max(0, state.answerDeadlineAt - Date.now());
    this.answerTimerId = window.setTimeout(() => {
      this.answerTimerId = null;
      this.handleAnswerTimeout();
    }, delay);
  }

  private handleAnswerTimeout(): void {
    const state = this.match();
    if (!this.isHost() || !state || state.phase !== 'answering' || !state.answererId) {
      return;
    }

    this.applyHostAction(() => timeoutMatchAnswer(this.requireMatch(), state.answererId ?? ''));
  }

  private hasAnswerDeadlinePassed(): boolean {
    const deadline = this.match()?.answerDeadlineAt;
    return deadline != null && Date.now() >= deadline;
  }

  private clearAnswerTimer(): void {
    if (this.answerTimerId == null) {
      return;
    }

    window.clearTimeout(this.answerTimerId);
    this.answerTimerId = null;
  }

  private requireMatch(): MatchState {
    const state = this.match();
    if (!state) {
      throw new Error('試合が開始されていません。');
    }
    return state;
  }
}

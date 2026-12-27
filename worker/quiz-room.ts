import { DurableObject } from 'cloudflare:workers';
import {
  ClientSignalMessage,
  RoomPlayer,
  ServerSignalMessage,
  SignalPayload,
  parseClientSignalMessage
} from '../src/app/models/signal-protocol';
import {
  isValidAnswerTimeLimit,
  isValidQuestionCount
} from '../src/app/online/match-options';
import {
  ROOM_CODE_TAKEN,
  isValidRoomCode,
  normalizeRoomCode
} from '../src/app/online/room-code';
import { attachIssueContext } from './issue-context';

interface SocketAttachment {
  peerId: string;
  roomCode: string;
  joined: boolean;
}

interface RoomRow extends Record<string, SqlStorageValue> {
  code: string;
  host_id: string;
  question_count: number;
  answer_time_limit: number;
  started: number;
}

interface PlayerRow extends Record<string, SqlStorageValue> {
  id: string;
  name: string;
}

const MAX_NAME_LENGTH = 20;

export class QuizRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          code TEXT NOT NULL,
          host_id TEXT NOT NULL,
          question_count INTEGER NOT NULL,
          answer_time_limit INTEGER NOT NULL DEFAULT 0,
          started INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS players (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          sort_order INTEGER NOT NULL
        );
      `);
      this.migrateSchema();
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const roomCode = normalizeRoomCode(new URL(request.url).searchParams.get('room') ?? '');
    attachIssueContext({
      'url.path': '/signal',
      'room.code': isValidRoomCode(roomCode) ? roomCode : undefined
    });

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket が必要です。', { status: 426 });
    }

    if (!isValidRoomCode(roomCode)) {
      return new Response('ルームコードが不正です。', { status: 400 });
    }

    const peerId = crypto.randomUUID();
    attachIssueContext({ 'session.id': peerId });

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({
      peerId,
      roomCode,
      joined: false
    } satisfies SocketAttachment);

    return new Response(null, { status: 101, webSocket: client });
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    this.attachSocketContext(ws);

    if (typeof message !== 'string') {
      this.send(ws, { type: 'error', message: '不正なメッセージです。' });
      return;
    }

    const parsed = parseJson(message);
    const clientMessage = parseClientSignalMessage(parsed);
    if (!clientMessage) {
      this.send(ws, { type: 'error', message: '不正なメッセージです。' });
      return;
    }

    attachIssueContext({ 'signal.message.type': clientMessage.type });
    this.pruneStalePlayers();
    this.handle(ws, clientMessage);
  }

  override async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string,
    _wasClean: boolean
  ): Promise<void> {
    this.attachSocketContext(ws);
    this.disconnect(ws);
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
      ws.close(code, reason);
    } else {
      ws.close();
    }
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    this.attachSocketContext(ws);
    this.disconnect(ws);
  }

  private attachSocketContext(ws: WebSocket): void {
    const attachment = this.readAttachment(ws);
    attachIssueContext({
      'url.path': '/signal',
      'room.code': attachment?.roomCode,
      'session.id': attachment?.peerId
    });
  }

  private handle(ws: WebSocket, message: ClientSignalMessage): void {
    switch (message.type) {
      case 'create':
        this.createRoom(
          ws,
          message.name,
          message.questionCount,
          message.answerTimeLimitSeconds,
          message.roomCode
        );
        return;
      case 'join':
        this.joinRoom(ws, message.name, message.roomCode);
        return;
      case 'start':
        this.startRoom(ws);
        return;
      case 'signal':
        this.relay(ws, message.to, message.data);
        return;
      case 'relay':
        this.relayMatch(ws, message.to, message.data);
        return;
    }
  }

  private createRoom(
    ws: WebSocket,
    rawName: string,
    questionCount: number,
    answerTimeLimitSeconds: number,
    rawRoomCode: string
  ): void {
    const attachment = this.attachment(ws);
    if (attachment.joined) {
      this.send(ws, { type: 'error', message: 'すでにルームに参加しています。' });
      return;
    }

    const name = normalizeName(rawName);
    if (!name) {
      this.send(ws, { type: 'error', message: '名前を入力してください。' });
      return;
    }

    if (!isValidQuestionCount(questionCount)) {
      this.send(ws, { type: 'error', message: '問題数は 1 から 50 の整数にしてください。' });
      return;
    }

    if (!isValidAnswerTimeLimit(answerTimeLimitSeconds)) {
      this.send(ws, { type: 'error', message: '回答時間は制限なしか、1 秒から 120 秒の整数にしてください。' });
      return;
    }

    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!isValidRoomCode(roomCode) || roomCode !== attachment.roomCode) {
      this.send(ws, { type: 'error', message: 'ルームコードが不正です。' });
      return;
    }

    if (this.readRoom()) {
      this.send(ws, { type: 'error', message: ROOM_CODE_TAKEN });
      return;
    }

    this.ctx.storage.sql.exec(
      'INSERT INTO room (id, code, host_id, question_count, answer_time_limit, started) VALUES (1, ?, ?, ?, ?, 0)',
      roomCode,
      attachment.peerId,
      questionCount,
      answerTimeLimitSeconds
    );
    this.ctx.storage.sql.exec(
      'INSERT INTO players (id, name, sort_order) VALUES (?, ?, 1)',
      attachment.peerId,
      name
    );
    ws.serializeAttachment({ ...attachment, joined: true } satisfies SocketAttachment);

    this.send(ws, {
      type: 'created',
      roomCode,
      peerId: attachment.peerId,
      players: this.listPlayers(),
      questionCount,
      answerTimeLimitSeconds
    });
  }

  private joinRoom(ws: WebSocket, rawName: string, rawRoomCode: string): void {
    const attachment = this.attachment(ws);
    if (attachment.joined) {
      this.send(ws, { type: 'error', message: 'すでにルームに参加しています。' });
      return;
    }

    const name = normalizeName(rawName);
    if (!name) {
      this.send(ws, { type: 'error', message: '名前を入力してください。' });
      return;
    }

    const roomCode = normalizeRoomCode(rawRoomCode);
    const room = this.readRoom();
    if (!room || roomCode !== attachment.roomCode || room.code !== roomCode) {
      this.send(ws, { type: 'error', message: 'ルームが見つかりません。' });
      return;
    }

    if (room.started === 1) {
      this.send(ws, { type: 'error', message: 'このルームはすでに試合中です。' });
      return;
    }

    const nextOrder = this.listPlayers().length + 1;
    this.ctx.storage.sql.exec(
      'INSERT INTO players (id, name, sort_order) VALUES (?, ?, ?)',
      attachment.peerId,
      name,
      nextOrder
    );
    ws.serializeAttachment({ ...attachment, joined: true } satisfies SocketAttachment);

    const players = this.listPlayers();
    this.send(ws, {
      type: 'joined',
      roomCode: room.code,
      peerId: attachment.peerId,
      hostId: room.host_id,
      players,
      questionCount: room.question_count,
      answerTimeLimitSeconds: room.answer_time_limit
    });

    this.broadcast(
      {
        type: 'peer-joined',
        peer: { id: attachment.peerId, name },
        players
      },
      attachment.peerId
    );
  }

  private startRoom(ws: WebSocket): void {
    const attachment = this.attachment(ws);
    const room = this.readRoom();
    if (!attachment.joined || !room) {
      this.send(ws, { type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    if (attachment.peerId !== room.host_id) {
      this.send(ws, { type: 'error', message: '試合を開始できるのはホストだけです。' });
      return;
    }

    if (room.started === 1) {
      this.send(ws, { type: 'error', message: 'すでに試合が始まっています。' });
      return;
    }

    if (this.listPlayers().length < 2) {
      this.send(ws, { type: 'error', message: '開始するには 2 人以上必要です。' });
      return;
    }

    this.ctx.storage.sql.exec('UPDATE room SET started = 1 WHERE id = 1');
    this.broadcast({ type: 'started' });
  }

  private relay(ws: WebSocket, to: string, data: SignalPayload): void {
    const attachment = this.attachment(ws);
    if (!attachment.joined || !this.readRoom()) {
      this.send(ws, { type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    const target = this.socketFor(to);
    if (!target) {
      this.send(ws, { type: 'error', message: '相手が見つかりません。' });
      return;
    }

    this.send(target, {
      type: 'signal',
      from: attachment.peerId,
      data
    });
  }

  private relayMatch(ws: WebSocket, to: string, data: unknown): void {
    const attachment = this.attachment(ws);
    if (!attachment.joined || !this.readRoom()) {
      this.send(ws, { type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    if (to === attachment.peerId) {
      this.send(ws, { type: 'error', message: '自分自身には送信できません。' });
      return;
    }

    const target = this.socketFor(to);
    if (!target) {
      this.send(ws, { type: 'error', message: '相手が見つかりません。' });
      return;
    }

    this.send(target, {
      type: 'relay',
      from: attachment.peerId,
      data
    });
  }

  private disconnect(ws: WebSocket): void {
    const attachment = this.readAttachment(ws);
    if (!attachment?.joined) {
      return;
    }

    ws.serializeAttachment({ ...attachment, joined: false } satisfies SocketAttachment);

    const room = this.readRoom();
    if (!room) {
      return;
    }

    this.ctx.storage.sql.exec('DELETE FROM players WHERE id = ?', attachment.peerId);
    const remaining = this.listPlayers();

    if (attachment.peerId === room.host_id || remaining.length === 0) {
      this.broadcast({ type: 'host-left' }, attachment.peerId);
      this.ctx.storage.sql.exec('DELETE FROM players');
      this.ctx.storage.sql.exec('DELETE FROM room');
      return;
    }

    this.broadcast({
      type: 'peer-left',
      peerId: attachment.peerId,
      players: remaining
    });
  }

  private pruneStalePlayers(): void {
    const room = this.readRoom();
    if (!room) {
      return;
    }

    const liveIds = new Set(
      this.ctx.getWebSockets().flatMap(socket => {
        const attachment = this.readAttachment(socket);
        return attachment?.joined ? [attachment.peerId] : [];
      })
    );

    for (const player of this.listPlayers()) {
      if (liveIds.has(player.id)) {
        continue;
      }

      this.ctx.storage.sql.exec('DELETE FROM players WHERE id = ?', player.id);
      if (player.id === room.host_id) {
        this.broadcast({ type: 'host-left' });
        this.ctx.storage.sql.exec('DELETE FROM players');
        this.ctx.storage.sql.exec('DELETE FROM room');
        return;
      }

      this.broadcast({
        type: 'peer-left',
        peerId: player.id,
        players: this.listPlayers()
      });
    }

    if (this.listPlayers().length === 0) {
      this.ctx.storage.sql.exec('DELETE FROM room');
    }
  }

  private migrateSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS _sql_schema_migrations (
        id INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const version = this.ctx.storage.sql.exec<{ version: number }>(
      'SELECT COALESCE(MAX(id), 0) as version FROM _sql_schema_migrations'
    ).one().version;

    if (version < 1) {
      this.ctx.storage.sql.exec('INSERT INTO _sql_schema_migrations (id) VALUES (1)');
    }

    if (version < 2) {
      const columns = this.ctx.storage.sql.exec<{ name: string }>(
        'PRAGMA table_info(room)'
      ).toArray();
      if (!columns.some(column => column.name === 'answer_time_limit')) {
        this.ctx.storage.sql.exec(
          'ALTER TABLE room ADD COLUMN answer_time_limit INTEGER NOT NULL DEFAULT 0'
        );
      }
      this.ctx.storage.sql.exec('INSERT INTO _sql_schema_migrations (id) VALUES (2)');
    }
  }

  private readRoom(): RoomRow | null {
    return this.ctx.storage.sql.exec<RoomRow>(
      'SELECT code, host_id, question_count, answer_time_limit, started FROM room WHERE id = 1'
    ).toArray()[0] ?? null;
  }

  private listPlayers(): RoomPlayer[] {
    return this.ctx.storage.sql.exec<PlayerRow>(
      'SELECT id, name FROM players ORDER BY sort_order ASC'
    ).toArray().map(player => ({
      id: player.id,
      name: player.name
    }));
  }

  private socketFor(peerId: string): WebSocket | undefined {
    return this.ctx.getWebSockets().find(socket => {
      const attachment = this.readAttachment(socket);
      return attachment?.joined === true && attachment.peerId === peerId;
    });
  }

  private broadcast(message: ServerSignalMessage, exceptPeerId?: string): void {
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = this.readAttachment(socket);
      if (!attachment?.joined || attachment.peerId === exceptPeerId) {
        continue;
      }
      this.send(socket, message);
    }
  }

  private send(ws: WebSocket, message: ServerSignalMessage): void {
    ws.send(JSON.stringify(message));
  }

  private attachment(ws: WebSocket): SocketAttachment {
    const attachment = this.readAttachment(ws);
    if (!attachment) {
      throw new Error('WebSocket attachment is missing');
    }
    return attachment;
  }

  private readAttachment(ws: WebSocket): SocketAttachment | null {
    const value = ws.deserializeAttachment();
    if (!isSocketAttachment(value)) {
      return null;
    }
    return value;
  }
}

function normalizeName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH);
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isSocketAttachment(value: unknown): value is SocketAttachment {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const attachment = value as Record<string, unknown>;
  return typeof attachment['peerId'] === 'string' &&
    typeof attachment['roomCode'] === 'string' &&
    typeof attachment['joined'] === 'boolean';
}

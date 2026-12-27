import { randomUUID } from 'node:crypto';
import {
  ClientSignalMessage,
  RoomPlayer,
  ServerSignalMessage,
  SignalPayload
} from '../app/models/signal-protocol';
import {
  isValidAnswerTimeLimit,
  isValidQuestionCount
} from '../app/online/match-options';
import {
  ROOM_CODE_TAKEN,
  isValidRoomCode,
  normalizeRoomCode
} from '../app/online/room-code';

export interface SignalPeer {
  id: string;
  send(message: ServerSignalMessage): void;
}

interface Room {
  code: string;
  hostId: string;
  questionCount: number;
  answerTimeLimitSeconds: number;
  started: boolean;
  players: Map<string, { peer: SignalPeer; name: string }>;
}

const MAX_NAME_LENGTH = 20;

export class SignalingHub {
  private readonly rooms = new Map<string, Room>();
  private readonly peerRooms = new Map<string, string>();

  createPeer(send: (message: ServerSignalMessage) => void): SignalPeer {
    return {
      id: randomUUID(),
      send
    };
  }

  handle(peer: SignalPeer, message: ClientSignalMessage): void {
    switch (message.type) {
      case 'create':
        this.createRoom(
          peer,
          message.name,
          message.questionCount,
          message.answerTimeLimitSeconds,
          message.roomCode
        );
        return;
      case 'join':
        this.joinRoom(peer, message.name, message.roomCode);
        return;
      case 'start':
        this.startRoom(peer);
        return;
      case 'signal':
        this.relay(peer, message.to, message.data);
        return;
      case 'relay':
        this.relayMatch(peer, message.to, message.data);
        return;
    }
  }

  disconnect(peer: SignalPeer): void {
    const roomCode = this.peerRooms.get(peer.id);
    if (!roomCode) {
      return;
    }

    const room = this.rooms.get(roomCode);
    this.peerRooms.delete(peer.id);
    if (!room) {
      return;
    }

    room.players.delete(peer.id);

    if (peer.id === room.hostId || room.players.size === 0) {
      for (const player of room.players.values()) {
        this.peerRooms.delete(player.peer.id);
        player.peer.send({ type: 'host-left' });
      }
      this.rooms.delete(roomCode);
      return;
    }

    const players = this.listPlayers(room);
    for (const player of room.players.values()) {
      player.peer.send({
        type: 'peer-left',
        peerId: peer.id,
        players
      });
    }
  }

  private createRoom(
    peer: SignalPeer,
    rawName: string,
    questionCount: number,
    answerTimeLimitSeconds: number,
    rawRoomCode: string
  ): void {
    if (this.peerRooms.has(peer.id)) {
      peer.send({ type: 'error', message: 'すでにルームに参加しています。' });
      return;
    }

    const name = this.normalizeName(rawName);
    if (!name) {
      peer.send({ type: 'error', message: '名前を入力してください。' });
      return;
    }

    if (!isValidQuestionCount(questionCount)) {
      peer.send({ type: 'error', message: '問題数は 1 から 50 の整数にしてください。' });
      return;
    }

    if (!isValidAnswerTimeLimit(answerTimeLimitSeconds)) {
      peer.send({ type: 'error', message: '回答時間は制限なしか、1 秒から 120 秒の整数にしてください。' });
      return;
    }

    const roomCode = normalizeRoomCode(rawRoomCode);
    if (!isValidRoomCode(roomCode)) {
      peer.send({ type: 'error', message: 'ルームコードが不正です。' });
      return;
    }

    if (this.rooms.has(roomCode)) {
      peer.send({ type: 'error', message: ROOM_CODE_TAKEN });
      return;
    }

    const room: Room = {
      code: roomCode,
      hostId: peer.id,
      questionCount,
      answerTimeLimitSeconds,
      started: false,
      players: new Map([[peer.id, { peer, name }]])
    };

    this.rooms.set(room.code, room);
    this.peerRooms.set(peer.id, room.code);
    peer.send({
      type: 'created',
      roomCode: room.code,
      peerId: peer.id,
      players: this.listPlayers(room),
      questionCount,
      answerTimeLimitSeconds
    });
  }

  private joinRoom(peer: SignalPeer, rawName: string, rawRoomCode: string): void {
    if (this.peerRooms.has(peer.id)) {
      peer.send({ type: 'error', message: 'すでにルームに参加しています。' });
      return;
    }

    const name = this.normalizeName(rawName);
    if (!name) {
      peer.send({ type: 'error', message: '名前を入力してください。' });
      return;
    }

    const roomCode = normalizeRoomCode(rawRoomCode);
    const room = this.rooms.get(roomCode);
    if (!room) {
      peer.send({ type: 'error', message: 'ルームが見つかりません。' });
      return;
    }

    if (room.started) {
      peer.send({ type: 'error', message: 'このルームはすでに試合中です。' });
      return;
    }

    room.players.set(peer.id, { peer, name });
    this.peerRooms.set(peer.id, room.code);

    const players = this.listPlayers(room);
    peer.send({
      type: 'joined',
      roomCode: room.code,
      peerId: peer.id,
      hostId: room.hostId,
      players,
      questionCount: room.questionCount,
      answerTimeLimitSeconds: room.answerTimeLimitSeconds
    });

    for (const player of room.players.values()) {
      if (player.peer.id === peer.id) {
        continue;
      }
      player.peer.send({
        type: 'peer-joined',
        peer: { id: peer.id, name },
        players
      });
    }
  }

  private startRoom(peer: SignalPeer): void {
    const room = this.roomFor(peer);
    if (!room) {
      peer.send({ type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    if (peer.id !== room.hostId) {
      peer.send({ type: 'error', message: '試合を開始できるのはホストだけです。' });
      return;
    }

    if (room.started) {
      peer.send({ type: 'error', message: 'すでに試合が始まっています。' });
      return;
    }

    if (room.players.size < 2) {
      peer.send({ type: 'error', message: '開始するには 2 人以上必要です。' });
      return;
    }

    room.started = true;
    for (const player of room.players.values()) {
      player.peer.send({ type: 'started' });
    }
  }

  private relay(peer: SignalPeer, to: string, data: SignalPayload): void {
    const room = this.roomFor(peer);
    if (!room) {
      peer.send({ type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    const target = room.players.get(to);
    if (!target) {
      peer.send({ type: 'error', message: '相手が見つかりません。' });
      return;
    }

    target.peer.send({
      type: 'signal',
      from: peer.id,
      data
    });
  }

  private relayMatch(peer: SignalPeer, to: string, data: unknown): void {
    const room = this.roomFor(peer);
    if (!room) {
      peer.send({ type: 'error', message: 'ルームに参加していません。' });
      return;
    }

    if (to === peer.id) {
      peer.send({ type: 'error', message: '自分自身には送信できません。' });
      return;
    }

    const target = room.players.get(to);
    if (!target) {
      peer.send({ type: 'error', message: '相手が見つかりません。' });
      return;
    }

    target.peer.send({
      type: 'relay',
      from: peer.id,
      data
    });
  }

  private roomFor(peer: SignalPeer): Room | undefined {
    const roomCode = this.peerRooms.get(peer.id);
    return roomCode ? this.rooms.get(roomCode) : undefined;
  }

  private listPlayers(room: Room): RoomPlayer[] {
    return [...room.players.values()].map(player => ({
      id: player.peer.id,
      name: player.name
    }));
  }

  private normalizeName(name: string): string {
    return name.trim().slice(0, MAX_NAME_LENGTH);
  }

}

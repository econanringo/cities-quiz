export interface RoomPlayer {
  id: string;
  name: string;
}

export interface IceCandidatePayload {
  candidate?: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string | null;
}

export interface SessionDescriptionPayload {
  type: 'offer' | 'answer' | 'pranswer' | 'rollback';
  sdp?: string;
}

export type SignalPayload = SessionDescriptionPayload | IceCandidatePayload;

export type ClientSignalMessage =
  | {
      type: 'create';
      name: string;
      questionCount: number;
      answerTimeLimitSeconds: number;
      roomCode: string;
    }
  | { type: 'join'; name: string; roomCode: string }
  | { type: 'start' }
  | { type: 'signal'; to: string; data: SignalPayload }
  | { type: 'relay'; to: string; data: unknown };

export type ServerSignalMessage =
  | {
      type: 'created';
      roomCode: string;
      peerId: string;
      players: RoomPlayer[];
      questionCount: number;
      answerTimeLimitSeconds: number;
    }
  | {
      type: 'joined';
      roomCode: string;
      peerId: string;
      hostId: string;
      players: RoomPlayer[];
      questionCount: number;
      answerTimeLimitSeconds: number;
    }
  | { type: 'peer-joined'; peer: RoomPlayer; players: RoomPlayer[] }
  | { type: 'peer-left'; peerId: string; players: RoomPlayer[] }
  | { type: 'started' }
  | { type: 'signal'; from: string; data: SignalPayload }
  | { type: 'relay'; from: string; data: unknown }
  | { type: 'host-left' }
  | { type: 'error'; message: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function parseClientSignalMessage(value: unknown): ClientSignalMessage | null {
  if (!isRecord(value) || typeof value['type'] !== 'string') {
    return null;
  }

  switch (value['type']) {
    case 'create':
      if (
        typeof value['name'] !== 'string' ||
        typeof value['questionCount'] !== 'number' ||
        typeof value['roomCode'] !== 'string'
      ) {
        return null;
      }
      if (
        value['answerTimeLimitSeconds'] !== undefined &&
        typeof value['answerTimeLimitSeconds'] !== 'number'
      ) {
        return null;
      }
      return {
        type: 'create',
        name: value['name'],
        questionCount: value['questionCount'],
        answerTimeLimitSeconds: typeof value['answerTimeLimitSeconds'] === 'number'
          ? value['answerTimeLimitSeconds']
          : 0,
        roomCode: value['roomCode']
      };
    case 'join':
      if (typeof value['name'] !== 'string' || typeof value['roomCode'] !== 'string') {
        return null;
      }
      return {
        type: 'join',
        name: value['name'],
        roomCode: value['roomCode']
      };
    case 'start':
      return { type: 'start' };
    case 'signal':
      if (typeof value['to'] !== 'string' || !isRecord(value['data'])) {
        return null;
      }
      return {
        type: 'signal',
        to: value['to'],
        data: value['data'] as SignalPayload
      };
    case 'relay':
      if (typeof value['to'] !== 'string' || !isRecord(value['data'])) {
        return null;
      }
      return {
        type: 'relay',
        to: value['to'],
        data: value['data']
      };
    default:
      return null;
  }
}

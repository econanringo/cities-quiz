import { isValidRoomCode, normalizeRoomCode } from './room-code';

export const JOIN_ROOM_QUERY_PARAM = 'room';
export const JOIN_ROOM_PATH = '/online/join';

export function roomCodeFromQuery(value: string | null | undefined): string {
  const normalized = normalizeRoomCode(value ?? '');
  return isValidRoomCode(normalized) ? normalized : '';
}

export function buildJoinSharePath(roomCode: string): string {
  const query = `${JOIN_ROOM_QUERY_PARAM}=${encodeURIComponent(roomCode)}`;
  return `${JOIN_ROOM_PATH}?${query}`;
}

export function buildJoinShareUrl(origin: string, roomCode: string): string {
  const path = buildJoinSharePath(roomCode);
  const trimmedOrigin = origin.replace(/\/$/, '');
  return trimmedOrigin ? `${trimmedOrigin}${path}` : path;
}

export function buildJoinShareText(url: string): string {
  return `市クイズの対戦に参加してください。\n${url}`;
}

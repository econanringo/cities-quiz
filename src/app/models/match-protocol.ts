import { MatchState } from '../online/match-engine';

export type DataChannelMessage =
  | { type: 'state'; state: MatchState }
  | { type: 'pick'; municipalityId: number }
  | { type: 'answer'; text: string }
  | { type: 'continue' }
  | { type: 'error'; message: string };

export function parseDataChannelMessage(value: unknown): DataChannelMessage | null {
  if (typeof value !== 'object' || value === null || !('type' in value)) {
    return null;
  }

  const message = value as { type: unknown; [key: string]: unknown };

  switch (message.type) {
    case 'state':
      return typeof message['state'] === 'object' && message['state'] !== null
        ? { type: 'state', state: message['state'] as MatchState }
        : null;
    case 'pick':
      return typeof message['municipalityId'] === 'number'
        ? { type: 'pick', municipalityId: message['municipalityId'] }
        : null;
    case 'answer':
      return typeof message['text'] === 'string'
        ? { type: 'answer', text: message['text'] }
        : null;
    case 'continue':
      return { type: 'continue' };
    case 'error':
      return typeof message['message'] === 'string'
        ? { type: 'error', message: message['message'] }
        : null;
    default:
      return null;
  }
}

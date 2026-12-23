import {
  buildJoinSharePath,
  buildJoinShareText,
  buildJoinShareUrl,
  roomCodeFromQuery
} from './share-url';

describe('share-url', () => {
  it('reads a valid room code from the query value', () => {
    expect(roomCodeFromQuery('abc234')).toBe('ABC234');
    expect(roomCodeFromQuery('  XYZ789  ')).toBe('XYZ789');
  });

  it('ignores missing or invalid room codes', () => {
    expect(roomCodeFromQuery(null)).toBe('');
    expect(roomCodeFromQuery('')).toBe('');
    expect(roomCodeFromQuery('short')).toBe('');
    expect(roomCodeFromQuery('ABC10O')).toBe('');
  });

  it('builds a join path and absolute share URL', () => {
    expect(buildJoinSharePath('ABC234')).toBe('/online/join?room=ABC234');
    expect(buildJoinShareUrl('https://example.com/', 'ABC234')).toBe(
      'https://example.com/online/join?room=ABC234'
    );
    expect(buildJoinShareUrl('', 'ABC234')).toBe('/online/join?room=ABC234');
  });

  it('puts the invite URL in the share text', () => {
    expect(buildJoinShareText('https://example.com/online/join?room=ABC234')).toBe(
      '市クイズの対戦に参加してください。\nhttps://example.com/online/join?room=ABC234'
    );
  });
});

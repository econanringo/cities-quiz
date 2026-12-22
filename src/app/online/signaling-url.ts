export function signalingUrl(roomCode: string): string {
  const { protocol, hostname, port, host } = window.location;
  const query = `room=${encodeURIComponent(roomCode)}`;

  if (port === '4200') {
    return `ws://${hostname}:4001/signal?${query}`;
  }

  const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${host}/signal?${query}`;
}

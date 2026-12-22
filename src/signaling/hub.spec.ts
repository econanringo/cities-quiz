import { SignalingHub, SignalPeer } from './hub';
import { ServerSignalMessage } from '../app/models/signal-protocol';

function createPeer(hub: SignalingHub): { peer: SignalPeer; messages: ServerSignalMessage[] } {
  const messages: ServerSignalMessage[] = [];
  const peer = hub.createPeer(message => messages.push(message));
  return { peer, messages };
}

describe('SignalingHub', () => {
  it('creates a room and lets another peer join', () => {
    const hub = new SignalingHub();
    const host = createPeer(hub);
    const guest = createPeer(hub);

    hub.handle(host.peer, {
      type: 'create',
      name: 'ホスト',
      questionCount: 10,
      roomCode: 'ABC234'
    });
    const created = host.messages.find(message => message.type === 'created');
    expect(created?.type).toBe('created');
    if (created?.type !== 'created') {
      return;
    }

    hub.handle(guest.peer, {
      type: 'join',
      name: 'ゲスト',
      roomCode: created.roomCode
    });

    expect(guest.messages.some(message => message.type === 'joined')).toBe(true);
    expect(host.messages.some(message => message.type === 'peer-joined')).toBe(true);
  });

  it('locks the room after start', () => {
    const hub = new SignalingHub();
    const host = createPeer(hub);
    const guest = createPeer(hub);
    const late = createPeer(hub);

    hub.handle(host.peer, {
      type: 'create',
      name: 'ホスト',
      questionCount: 5,
      roomCode: 'XYZ789'
    });
    const created = host.messages.find(message => message.type === 'created');
    if (created?.type !== 'created') {
      throw new Error('room was not created');
    }

    hub.handle(guest.peer, {
      type: 'join',
      name: 'ゲスト',
      roomCode: created.roomCode
    });
    hub.handle(host.peer, { type: 'start' });
    hub.handle(late.peer, {
      type: 'join',
      name: '遅刻',
      roomCode: created.roomCode
    });

    expect(late.messages.at(-1)).toEqual({
      type: 'error',
      message: 'このルームはすでに試合中です。'
    });
  });
});

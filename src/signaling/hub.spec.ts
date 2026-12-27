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
      answerTimeLimitSeconds: 15,
      roomCode: 'ABC234'
    });
    const created = host.messages.find(message => message.type === 'created');
    expect(created?.type).toBe('created');
    if (created?.type !== 'created') {
      return;
    }
    expect(created.answerTimeLimitSeconds).toBe(15);

    hub.handle(guest.peer, {
      type: 'join',
      name: 'ゲスト',
      roomCode: created.roomCode
    });

    const joined = guest.messages.find(message => message.type === 'joined');
    expect(joined?.type).toBe('joined');
    if (joined?.type === 'joined') {
      expect(joined.answerTimeLimitSeconds).toBe(15);
    }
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
      answerTimeLimitSeconds: 0,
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

  it('relays match messages when a direct channel is unavailable', () => {
    const hub = new SignalingHub();
    const host = createPeer(hub);
    const guest = createPeer(hub);

    hub.handle(host.peer, {
      type: 'create',
      name: 'ホスト',
      questionCount: 5,
      answerTimeLimitSeconds: 0,
      roomCode: 'RLY234'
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
    hub.handle(host.peer, {
      type: 'relay',
      to: guest.peer.id,
      data: { type: 'state', state: { phase: 'picking' } }
    });

    expect(guest.messages.at(-1)).toEqual({
      type: 'relay',
      from: host.peer.id,
      data: { type: 'state', state: { phase: 'picking' } }
    });
  });
});

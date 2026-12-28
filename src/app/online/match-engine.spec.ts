import { Municipality } from '../models/municipality';
import {
  continueMatch,
  createMatchState,
  disconnectPlayer,
  submitMatchAnswer,
  timeoutMatchAnswer
} from './match-engine';

const municipalities: Municipality[] = [
  { id: 1, name: '相生市', readings: ['あいおいし'], prefectures: ['兵庫県'] },
  { id: 2, name: '愛西市', readings: ['あいさいし'], prefectures: ['愛知県'] },
  { id: 3, name: '明石市', readings: ['あかしし'], prefectures: ['兵庫県'] }
];

const firstUnused = () => 0;

describe('match-engine', () => {
  const players = [
    { id: 'host', name: 'ホスト' },
    { id: 'guest', name: 'ゲスト' }
  ];

  it('deals an unused city at the start of a match', () => {
    const state = createMatchState(players, 2, 0, municipalities, firstUnused);

    expect(state.phase).toBe('answering');
    expect(state.municipality?.id).toBe(1);
    expect(state.answererId).toBe('host');
    expect(state.usedIds).toEqual([1]);
  });

  it('deals a different unused city on the next round', () => {
    let state = createMatchState(players, 2, 0, municipalities, firstUnused);
    state = submitMatchAnswer(state, 'host', '兵庫').state;
    state = continueMatch(state, municipalities, firstUnused).state;

    expect(state.round).toBe(2);
    expect(state.municipality?.id).toBe(2);
    expect(state.usedIds).toEqual([1, 2]);
    expect(state.starterId).toBe('guest');
    expect(state.answererId).toBe('guest');
    expect(state.phase).toBe('answering');
  });

  it('moves the answer right after a wrong answer', () => {
    const state = createMatchState(players, 2, 0, municipalities, firstUnused);

    const result = submitMatchAnswer(state, 'host', '東京');
    expect(result.state.phase).toBe('answering');
    expect(result.state.answererId).toBe('guest');
    expect(result.state.players.find(player => player.id === 'host')?.score).toBe(0);
  });

  it('passes the question when every player answers incorrectly', () => {
    let state = createMatchState(players, 2, 0, municipalities, firstUnused);
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = submitMatchAnswer(state, 'guest', '大阪').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBeNull();
    expect(state.players.every(player => player.score === 0)).toBe(true);
  });

  it('rotates the first answerer after a round', () => {
    let state = createMatchState(players, 2, 0, municipalities, firstUnused);
    state = submitMatchAnswer(state, 'host', '兵庫県').state;
    state = continueMatch(state, municipalities, firstUnused).state;

    expect(state.round).toBe(2);
    expect(state.starterId).toBe('guest');
    expect(state.phase).toBe('answering');
  });

  it('awards the steal to the next player', () => {
    let state = createMatchState(players, 1, 0, municipalities, firstUnused);
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = submitMatchAnswer(state, 'guest', '兵庫').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBe('guest');
    expect(state.players.find(player => player.id === 'guest')?.score).toBe(1);
  });

  it('moves the answer right after a timeout', () => {
    const state = createMatchState(players, 2, 10, municipalities, firstUnused);

    const result = timeoutMatchAnswer(state, 'host');
    expect(result.state.phase).toBe('answering');
    expect(result.state.answererId).toBe('guest');
    expect(result.state.attempts.at(-1)?.timedOut).toBe(true);
    expect(result.state.players.find(player => player.id === 'host')?.score).toBe(0);
  });

  it('passes the question when every player times out', () => {
    let state = createMatchState(players, 2, 10, municipalities, firstUnused);
    state = timeoutMatchAnswer(state, 'host').state;
    state = timeoutMatchAnswer(state, 'guest').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBeNull();
    expect(state.lastResult?.attempts.every(attempt => attempt.timedOut)).toBe(true);
  });

  it('skips a disconnected answerer', () => {
    let state = createMatchState(
      [...players, { id: 'third', name: '三人目' }],
      1,
      0,
      municipalities,
      firstUnused
    );
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = disconnectPlayer(state, 'guest');

    expect(state.phase).toBe('answering');
    expect(state.answererId).toBe('third');
  });
});

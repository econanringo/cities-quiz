import { Municipality } from '../models/municipality';
import {
  continueMatch,
  createMatchState,
  disconnectPlayer,
  pickMunicipality,
  submitMatchAnswer,
  timeoutMatchAnswer
} from './match-engine';

const municipalities = new Map<number, Municipality>([
  [1, { id: 1, name: '相生市', readings: ['あいおいし'], prefectures: ['兵庫県'] }],
  [2, { id: 2, name: '愛西市', readings: ['あいさいし'], prefectures: ['愛知県'] }],
  [3, { id: 3, name: '明石市', readings: ['あかしし'], prefectures: ['兵庫県'] }]
]);

const lookup = (id: number) => municipalities.get(id);

describe('match-engine', () => {
  const players = [
    { id: 'host', name: 'ホスト' },
    { id: 'guest', name: 'ゲスト' }
  ];

  it('rejects a used municipality id', () => {
    let state = createMatchState(players, 2);
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = submitMatchAnswer(state, 'host', '兵庫').state;
    state = continueMatch(state).state;

    const result = pickMunicipality(state, 'guest', 1, lookup);
    expect(result.error).toBe('その番号はすでに使われています。');
  });

  it('moves the answer right after a wrong answer', () => {
    let state = createMatchState(players, 2);
    state = pickMunicipality(state, 'host', 1, lookup).state;

    const result = submitMatchAnswer(state, 'host', '東京');
    expect(result.state.phase).toBe('answering');
    expect(result.state.answererId).toBe('guest');
    expect(result.state.players.find(player => player.id === 'host')?.score).toBe(0);
  });

  it('passes the question when every player answers incorrectly', () => {
    let state = createMatchState(players, 2);
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = submitMatchAnswer(state, 'guest', '大阪').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBeNull();
    expect(state.players.every(player => player.score === 0)).toBe(true);
  });

  it('rotates the picker after a round', () => {
    let state = createMatchState(players, 2);
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = submitMatchAnswer(state, 'host', '兵庫県').state;
    state = continueMatch(state).state;

    expect(state.round).toBe(2);
    expect(state.pickerId).toBe('guest');
    expect(state.phase).toBe('picking');
  });

  it('awards the steal to the next player', () => {
    let state = createMatchState(players, 1);
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = submitMatchAnswer(state, 'guest', '兵庫').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBe('guest');
    expect(state.players.find(player => player.id === 'guest')?.score).toBe(1);
  });

  it('moves the answer right after a timeout', () => {
    let state = createMatchState(players, 2, 10);
    state = pickMunicipality(state, 'host', 1, lookup).state;

    const result = timeoutMatchAnswer(state, 'host');
    expect(result.state.phase).toBe('answering');
    expect(result.state.answererId).toBe('guest');
    expect(result.state.attempts.at(-1)?.timedOut).toBe(true);
    expect(result.state.players.find(player => player.id === 'host')?.score).toBe(0);
  });

  it('passes the question when every player times out', () => {
    let state = createMatchState(players, 2, 10);
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = timeoutMatchAnswer(state, 'host').state;
    state = timeoutMatchAnswer(state, 'guest').state;

    expect(state.phase).toBe('reveal');
    expect(state.lastResult?.winnerId).toBeNull();
    expect(state.lastResult?.attempts.every(attempt => attempt.timedOut)).toBe(true);
  });

  it('skips a disconnected answerer', () => {
    let state = createMatchState(
      [...players, { id: 'third', name: '三人目' }],
      1
    );
    state = pickMunicipality(state, 'host', 1, lookup).state;
    state = submitMatchAnswer(state, 'host', '東京').state;
    state = disconnectPlayer(state, 'guest');

    expect(state.phase).toBe('answering');
    expect(state.answererId).toBe('third');
  });
});

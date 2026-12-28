import { Municipality } from '../models/municipality';
import { isCorrectPrefecture } from './answer-check';

export type MatchPhase = 'answering' | 'reveal' | 'finished';

export interface MatchPlayer {
  id: string;
  name: string;
  score: number;
  connected: boolean;
}

export interface MatchAttempt {
  playerId: string;
  answer: string;
  correct: boolean;
  timedOut?: boolean;
}

export interface MatchRoundResult {
  municipalityId: number;
  municipalityName: string;
  readings: string[];
  prefectures: string[];
  winnerId: string | null;
  attempts: MatchAttempt[];
}

export interface MatchState {
  questionCount: number;
  answerTimeLimitSeconds: number;
  answerDeadlineAt: number | null;
  answerRemainingMs: number | null;
  round: number;
  players: MatchPlayer[];
  starterId: string;
  answererId: string | null;
  usedIds: number[];
  municipality: Municipality | null;
  phase: MatchPhase;
  lastResult: MatchRoundResult | null;
  attempts: MatchAttempt[];
  attemptedIds: string[];
}

export interface MatchActionResult {
  state: MatchState;
  error?: string;
}

export function createMatchState(
  players: { id: string; name: string }[],
  questionCount: number,
  answerTimeLimitSeconds = 0,
  municipalities: readonly Municipality[] = [],
  random: () => number = Math.random
): MatchState {
  const matchPlayers = players.map(player => ({
    id: player.id,
    name: player.name,
    score: 0,
    connected: true
  }));

  return dealQuestion(
    {
      questionCount,
      answerTimeLimitSeconds,
      answerDeadlineAt: null,
      answerRemainingMs: null,
      round: 1,
      players: matchPlayers,
      starterId: matchPlayers[0]?.id ?? '',
      answererId: null,
      usedIds: [],
      municipality: null,
      phase: 'answering',
      lastResult: null,
      attempts: [],
      attemptedIds: []
    },
    municipalities,
    random
  ).state;
}

export function submitMatchAnswer(
  state: MatchState,
  playerId: string,
  answer: string
): MatchActionResult {
  if (state.phase !== 'answering' || !state.municipality) {
    return { state, error: 'いまは回答できません。' };
  }

  if (playerId !== state.answererId) {
    return { state, error: '回答できるのは回答権のある人だけです。' };
  }

  const trimmed = answer.trim();
  if (!trimmed) {
    return { state, error: '都道府県名を入力してください。' };
  }

  const correct = isCorrectPrefecture(trimmed, state.municipality.prefectures);
  const attempts = [
    ...state.attempts,
    { playerId, answer: trimmed, correct }
  ];
  const attemptedIds = [...state.attemptedIds, playerId];

  if (correct) {
    return {
      state: revealRound(
        {
          ...state,
          players: state.players.map(player =>
            player.id === playerId
              ? { ...player, score: player.score + 1 }
              : player
          )
        },
        playerId,
        attempts
      )
    };
  }

  const nextAnswererId = nextEligibleAnswerer(state, attemptedIds, playerId);
  if (!nextAnswererId) {
    return {
      state: revealRound(
        { ...state, attemptedIds },
        null,
        attempts
      )
    };
  }

  return {
    state: {
      ...state,
      attemptedIds,
      answererId: nextAnswererId,
      attempts
    }
  };
}

export function timeoutMatchAnswer(
  state: MatchState,
  playerId: string
): MatchActionResult {
  if (state.phase !== 'answering' || !state.municipality) {
    return { state, error: 'いまは回答できません。' };
  }

  if (playerId !== state.answererId) {
    return { state, error: '回答できるのは回答権のある人だけです。' };
  }

  const attempts = [
    ...state.attempts,
    { playerId, answer: '', correct: false, timedOut: true }
  ];
  const attemptedIds = [...state.attemptedIds, playerId];
  const nextAnswererId = nextEligibleAnswerer(state, attemptedIds, playerId);

  if (!nextAnswererId) {
    return {
      state: revealRound(
        { ...state, attemptedIds },
        null,
        attempts
      )
    };
  }

  return {
    state: {
      ...state,
      attemptedIds,
      answererId: nextAnswererId,
      attempts
    }
  };
}

export function continueMatch(
  state: MatchState,
  municipalities: readonly Municipality[] = [],
  random: () => number = Math.random
): MatchActionResult {
  if (state.phase !== 'reveal') {
    return { state, error: 'まだ次の問題へ進めません。' };
  }

  if (state.round >= state.questionCount || connectedPlayers(state).length < 2) {
    return {
      state: finishMatch(state)
    };
  }

  const nextStarterId = nextConnectedPlayerId(state, state.starterId);
  if (!nextStarterId) {
    return {
      state: finishMatch(state)
    };
  }

  return dealQuestion(
    {
      ...state,
      round: state.round + 1,
      starterId: nextStarterId,
      answererId: null,
      municipality: null,
      attempts: [],
      attemptedIds: [],
      answerDeadlineAt: null,
      answerRemainingMs: null
    },
    municipalities,
    random
  );
}

export function disconnectPlayer(state: MatchState, playerId: string): MatchState {
  const players = state.players.map(player =>
    player.id === playerId ? { ...player, connected: false } : player
  );
  let nextState: MatchState = { ...state, players };

  if (connectedPlayers(nextState).length < 2) {
    return finishMatch(nextState);
  }

  if (nextState.phase === 'answering' && nextState.answererId === playerId) {
    const attemptedIds = nextState.attemptedIds.includes(playerId)
      ? nextState.attemptedIds
      : [...nextState.attemptedIds, playerId];
    const nextAnswererId = nextEligibleAnswerer(nextState, attemptedIds, playerId);

    if (!nextAnswererId || !nextState.municipality) {
      return revealRound(
        { ...nextState, attemptedIds },
        null,
        nextState.attempts
      );
    }

    nextState = {
      ...nextState,
      attemptedIds,
      answererId: nextAnswererId
    };
  }

  return nextState;
}

export function matchWinners(state: MatchState): MatchPlayer[] {
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  const top = ranked[0]?.score ?? 0;
  return ranked.filter(player => player.score === top);
}

function dealQuestion(
  state: MatchState,
  municipalities: readonly Municipality[],
  random: () => number
): MatchActionResult {
  const unused = municipalities.filter(item => !state.usedIds.includes(item.id));
  if (unused.length === 0) {
    return { state: finishMatch(state) };
  }

  const index = Math.min(unused.length - 1, Math.floor(random() * unused.length));
  const municipality = unused[index];
  if (!municipality) {
    return { state: finishMatch(state) };
  }

  const starter = state.players.find(player => player.id === state.starterId);
  const answererId = starter?.connected
    ? starter.id
    : nextConnectedPlayerId(state, state.starterId);

  if (!answererId) {
    return { state: finishMatch(state) };
  }

  return {
    state: {
      ...state,
      usedIds: [...state.usedIds, municipality.id],
      municipality,
      phase: 'answering',
      answererId,
      attemptedIds: [],
      lastResult: null,
      attempts: [],
      answerDeadlineAt: null,
      answerRemainingMs: null
    }
  };
}

function finishMatch(state: MatchState): MatchState {
  return {
    ...state,
    phase: 'finished',
    answererId: null,
    municipality: null,
    answerDeadlineAt: null,
    answerRemainingMs: null
  };
}

function revealRound(
  state: MatchState,
  winnerId: string | null,
  attempts: MatchAttempt[]
): MatchState {
  const municipality = state.municipality;
  if (!municipality) {
    return { ...state, phase: 'reveal', answererId: null };
  }

  return {
    ...state,
    phase: 'reveal',
    answererId: null,
    attemptedIds: attempts.map(attempt => attempt.playerId),
    attempts,
    answerDeadlineAt: null,
    answerRemainingMs: null,
    lastResult: {
      municipalityId: municipality.id,
      municipalityName: municipality.name,
      readings: municipality.readings,
      prefectures: municipality.prefectures,
      winnerId,
      attempts
    }
  };
}

function connectedPlayers(state: MatchState): MatchPlayer[] {
  return state.players.filter(player => player.connected);
}

function nextConnectedPlayerId(state: MatchState, fromId: string): string | null {
  const start = state.players.findIndex(player => player.id === fromId);
  if (start < 0) {
    return connectedPlayers(state)[0]?.id ?? null;
  }

  for (let offset = 1; offset <= state.players.length; offset++) {
    const player = state.players[(start + offset) % state.players.length];
    if (player?.connected) {
      return player.id;
    }
  }

  return null;
}

function nextEligibleAnswerer(
  state: MatchState,
  attemptedIds: string[],
  fromId: string
): string | null {
  const start = state.players.findIndex(player => player.id === fromId);
  if (start < 0) {
    return null;
  }

  for (let offset = 1; offset <= state.players.length; offset++) {
    const player = state.players[(start + offset) % state.players.length];
    if (player?.connected && !attemptedIds.includes(player.id)) {
      return player.id;
    }
  }

  return null;
}

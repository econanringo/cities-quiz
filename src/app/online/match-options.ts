export const MIN_QUESTIONS = 1;
export const MAX_QUESTIONS = 50;
export const MIN_ANSWER_TIME_LIMIT_SECONDS = 1;
export const MAX_ANSWER_TIME_LIMIT_SECONDS = 120;

export function isValidQuestionCount(questionCount: number): boolean {
  return Number.isInteger(questionCount) &&
    questionCount >= MIN_QUESTIONS &&
    questionCount <= MAX_QUESTIONS;
}

export function isValidAnswerTimeLimit(seconds: number): boolean {
  return seconds === 0 || (
    Number.isInteger(seconds) &&
    seconds >= MIN_ANSWER_TIME_LIMIT_SECONDS &&
    seconds <= MAX_ANSWER_TIME_LIMIT_SECONDS
  );
}

export function formatAnswerTimeLimit(seconds: number): string {
  return seconds > 0 ? `${seconds}秒` : '制限なし';
}

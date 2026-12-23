import { Injectable, signal, computed } from '@angular/core';
import { Municipality } from '../models/municipality';
import { isCorrectPrefecture } from '../online/answer-check';

@Injectable({
  providedIn: 'root'
})
export class GameService {

  readonly questions = signal<Municipality[]>([]);
  readonly currentIndex = signal(0);
  readonly score = signal(0);
  readonly answeredCount = signal(0);

  readonly answer = signal('');
  readonly isAnswered = signal(false);
  readonly isCorrect = signal(false);

  // 全問題数
  readonly total = computed(() =>
    this.questions().length
  );

  // 現在の問題
  readonly currentQuestion = computed(() =>
    this.questions()[this.currentIndex()]
  );

  // ゲーム終了判定
  readonly isFinished = computed(() =>
    this.total() > 0 &&
    this.currentIndex() >= this.total()
  );

  // 正答率
  readonly accuracy = computed(() =>
    this.answeredCount() === 0
      ? 0
      : Math.round(
          this.score() / this.answeredCount() * 100
        )
  );

  // 進捗率
  readonly progress = computed(() =>
    this.total() === 0
      ? 0
      : this.answeredCount() / this.total() * 100
  );

  // ゲーム開始
  start(questions: Municipality[]): void {
    this.questions.set(shuffleQuestions(questions));

    this.currentIndex.set(0);
    this.score.set(0);
    this.answeredCount.set(0);
    this.resetAnswer();
  }

  // 回答処理
  submit(): void {
    const question = this.currentQuestion();

    if (
      !question ||
      this.isAnswered() ||
      !this.answer().trim()
    ) {
      return;
    }

    const correct = isCorrectPrefecture(this.answer(), question.prefectures);

    this.isCorrect.set(correct);
    this.isAnswered.set(true);
    this.answeredCount.update(n => n + 1);

    if (correct) {
      this.score.update(n => n + 1);
    }
  }

  // 次の問題へ
  next(): void {
    if (!this.isAnswered() || this.isFinished()) {
      return;
    }

    this.currentIndex.update(n => n + 1);
    this.resetAnswer();
  }

  // リスタート
  restart(): void {
    this.start(this.questions());
  }

  // 回答状態の初期化
  private resetAnswer(): void {
    this.answer.set('');
    this.isAnswered.set(false);
    this.isCorrect.set(false);
  }
}

export function shuffleQuestions(
  questions: readonly Municipality[],
  random: () => number = Math.random
): Municipality[] {
  const shuffled = [...questions];

  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const current = shuffled[i];
    const swap = shuffled[j];

    if (current === undefined || swap === undefined) {
      continue;
    }

    shuffled[i] = swap;
    shuffled[j] = current;
  }

  return shuffled;
}

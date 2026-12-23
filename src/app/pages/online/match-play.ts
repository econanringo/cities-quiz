import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  PLATFORM_ID,
  signal,
  viewChild
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatList, MatListItem } from '@angular/material/list';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatchService } from '../../services/match.service';
import { matchWinners } from '../../online/match-engine';
import { formatAnswerTimeLimit } from '../../online/match-options';

@Component({
  selector: 'app-match-play',
  imports: [
    FormField,
    RouterLink,
    MatButton,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardContent,
    MatFormField,
    MatLabel,
    MatInput,
    MatList,
    MatListItem,
    MatProgressBar,
    MatProgressSpinner
  ],
  templateUrl: './match-play.html',
  styleUrl: './online.scss'
})
export class MatchPlay {
  readonly match = inject(MatchService);
  private readonly router = inject(Router);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly pickModel = signal({ municipalityId: '' });
  readonly answerModel = signal({ quizAnswer: '' });
  readonly remainingMs = signal<number | null>(null);

  readonly state = computed(() => this.match.match());

  readonly picker = computed(() => {
    const state = this.state();
    return state?.players.find(player => player.id === state.pickerId) ?? null;
  });

  readonly answerer = computed(() => {
    const state = this.state();
    return state?.players.find(player => player.id === state.answererId) ?? null;
  });

  readonly canPick = computed(() => {
    const state = this.state();
    return !!state &&
      state.phase === 'picking' &&
      state.pickerId === this.match.localPlayerId();
  });

  readonly canAnswer = computed(() => {
    const state = this.state();
    return !!state &&
      state.phase === 'answering' &&
      state.answererId === this.match.localPlayerId();
  });

  readonly canSubmitAnswer = computed(() =>
    this.canAnswer() && this.remainingSeconds() !== 0
  );

  readonly pickForm = form(this.pickModel, path => {
    required(path.municipalityId, { message: '番号を入力してください。' });
    disabled(path.municipalityId, {
      when: () => !this.canPick()
    });
  });

  readonly answerForm = form(this.answerModel, path => {
    required(path.quizAnswer, { message: '都道府県名を入力してください。' });
    disabled(path.quizAnswer, {
      when: () => !this.canSubmitAnswer()
    });
  });

  readonly isMyTurn = computed(() => this.canPick() || this.canAnswer());

  readonly currentActorId = computed(() => {
    const state = this.state();
    if (!state) {
      return null;
    }
    if (state.phase === 'picking') {
      return state.pickerId;
    }
    if (state.phase === 'answering') {
      return state.answererId;
    }
    return null;
  });

  readonly winners = computed(() => {
    const state = this.state();
    return state ? matchWinners(state) : [];
  });

  readonly remainingSeconds = computed(() => {
    const remainingMs = this.remainingMs();
    return remainingMs == null ? null : Math.ceil(remainingMs / 1000);
  });

  readonly timeProgress = computed(() => {
    const state = this.state();
    const remainingMs = this.remainingMs();
    if (!state?.answerTimeLimitSeconds || remainingMs == null) {
      return 0;
    }
    return (remainingMs / (state.answerTimeLimitSeconds * 1000)) * 100;
  });

  readonly showAnswerTimer = computed(() => {
    const state = this.state();
    return !!state &&
      state.phase === 'answering' &&
      state.answerTimeLimitSeconds > 0 &&
      this.remainingSeconds() != null;
  });

  readonly lastAttemptTimedOut = computed(() => {
    const attempts = this.state()?.attempts ?? [];
    return attempts.at(-1)?.timedOut === true;
  });

  readonly answerTimeLimitLabel = computed(() =>
    formatAnswerTimeLimit(this.state()?.answerTimeLimitSeconds ?? 0)
  );

  readonly turnBanner = computed(() => {
    const state = this.state();
    if (!state || (state.phase !== 'picking' && state.phase !== 'answering')) {
      return null;
    }

    const actor = state.phase === 'picking' ? this.picker() : this.answerer();
    const actorName = actor?.name ?? '相手';
    const mine = this.isMyTurn();
    const twoPlayer = state.players.length === 2;
    const title = mine
      ? '自分のターンです'
      : twoPlayer
        ? '相手のターンです'
        : `${actorName}のターンです`;
    const detail = state.phase === 'picking'
      ? (mine
        ? '番号を指定してください。'
        : `${actorName}が番号を指定しています。`)
      : (mine
        ? '都道府県名を回答してください。'
        : `${actorName}が回答しています。`);

    return { title, detail, mine };
  });

  readonly statusText = computed(() => {
    const banner = this.turnBanner();
    if (banner) {
      return `${banner.title}。${banner.detail}`;
    }

    const state = this.state();
    if (!state) {
      return '接続を待っています。';
    }
    if (state.phase === 'reveal') {
      return 'この問題の結果です。';
    }
    return '試合が終了しました。';
  });

  private readonly pickInput = viewChild<ElementRef<HTMLInputElement>>('pickInput');
  private readonly answerInput = viewChild<ElementRef<HTMLInputElement>>('answerInput');

  constructor() {
    effect(() => {
      const phase = this.match.phase();
      if (phase === 'lobby') {
        void this.router.navigate(['/online/lobby']);
        return;
      }
      if (phase === 'idle') {
        void this.router.navigate(['/']);
        return;
      }

      if (this.canPick()) {
        queueMicrotask(() => this.pickInput()?.nativeElement.focus());
      } else if (this.canAnswer()) {
        queueMicrotask(() => this.answerInput()?.nativeElement.focus());
      }
    });

    effect(onCleanup => {
      const state = this.state();
      const remainingAtReceipt = state?.answerRemainingMs;
      if (
        !this.isBrowser ||
        !state ||
        state.phase !== 'answering' ||
        state.answerTimeLimitSeconds <= 0 ||
        remainingAtReceipt == null
      ) {
        this.remainingMs.set(null);
        return;
      }

      const startedAt = Date.now();
      const tick = () => {
        this.remainingMs.set(Math.max(0, remainingAtReceipt - (Date.now() - startedAt)));
      };
      tick();
      const timerId = window.setInterval(tick, 200);
      onCleanup(() => window.clearInterval(timerId));
    });
  }

  submitPick(event: Event): void {
    event.preventDefault();
    if (!this.canPick() || this.pickForm().invalid()) {
      return;
    }

    this.match.pick(Number(this.pickModel().municipalityId));
    this.pickModel.set({ municipalityId: '' });
  }

  submitAnswer(event: Event): void {
    event.preventDefault();
    if (!this.canAnswer() || this.answerForm().invalid() || this.remainingSeconds() === 0) {
      return;
    }

    this.match.answer(this.answerModel().quizAnswer);
    this.answerModel.set({ quizAnswer: '' });
  }

  continueRound(): void {
    this.match.continueRound();
  }

  playerName(playerId: string | null): string {
    if (!playerId) {
      return '';
    }
    return this.state()?.players.find(player => player.id === playerId)?.name ?? '';
  }

  isLocalPlayer(playerId: string): boolean {
    return playerId === this.match.localPlayerId();
  }

  isCurrentActor(playerId: string): boolean {
    return playerId === this.currentActorId();
  }

  attemptLabel(answer: string, timedOut?: boolean): string {
    return timedOut ? '時間切れ' : answer;
  }

  async leave(): Promise<void> {
    this.match.leave();
    await this.router.navigate(['/']);
  }
}

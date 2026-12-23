import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormField, form, required } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatList, MatListItem } from '@angular/material/list';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatchService } from '../../services/match.service';
import { matchWinners } from '../../online/match-engine';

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
    MatProgressSpinner
  ],
  templateUrl: './match-play.html',
  styleUrl: './online.scss'
})
export class MatchPlay {
  readonly match = inject(MatchService);
  private readonly router = inject(Router);

  readonly pickModel = signal({ municipalityId: '' });
  readonly answerModel = signal({ quizAnswer: '' });

  readonly pickForm = form(this.pickModel, path => {
    required(path.municipalityId, { message: '番号を入力してください。' });
  });

  readonly answerForm = form(this.answerModel, path => {
    required(path.quizAnswer, { message: '都道府県名を入力してください。' });
  });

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

  readonly winners = computed(() => {
    const state = this.state();
    return state ? matchWinners(state) : [];
  });

  readonly statusText = computed(() => {
    const state = this.state();
    if (!state) {
      return '接続を待っています。';
    }
    if (state.phase === 'picking') {
      return `${this.picker()?.name ?? '手番の人'}が番号を指定します。`;
    }
    if (state.phase === 'answering') {
      return `${this.answerer()?.name ?? '回答者'}が回答します。`;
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
    if (!this.canAnswer() || this.answerForm().invalid()) {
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

  async leave(): Promise<void> {
    this.match.leave();
    await this.router.navigate(['/']);
  }
}

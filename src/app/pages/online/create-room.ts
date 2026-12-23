import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  disabled,
  FormField,
  form,
  max,
  maxLength,
  min,
  required,
  validate
} from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import {
  MAX_ANSWER_TIME_LIMIT_SECONDS,
  MIN_ANSWER_TIME_LIMIT_SECONDS
} from '../../online/match-options';
import { MatchService } from '../../services/match.service';

@Component({
  selector: 'app-create-room',
  imports: [
    FormField,
    RouterLink,
    MatButton,
    MatCard,
    MatCardContent,
    MatCheckbox,
    MatError,
    MatFormField,
    MatHint,
    MatLabel,
    MatInput,
    MatIcon
  ],
  templateUrl: './create-room.html',
  styleUrl: './online.scss'
})
export class CreateRoom {
  private readonly match = inject(MatchService);
  private readonly router = inject(Router);

  readonly submitting = signal(false);
  readonly error = signal('');
  readonly minAnswerTimeLimitSeconds = MIN_ANSWER_TIME_LIMIT_SECONDS;
  readonly maxAnswerTimeLimitSeconds = MAX_ANSWER_TIME_LIMIT_SECONDS;

  readonly model = signal({
    playerName: '',
    questionCount: '10',
    noAnswerTimeLimit: true,
    answerTimeLimitSeconds: 10 as number | null
  });

  readonly createForm = form(this.model, path => {
    required(path.playerName, { message: '名前を入力してください。' });
    maxLength(path.playerName, 20, { message: '名前は 20 文字以内にしてください。' });
    required(path.questionCount, { message: '問題数を選んでください。' });
    disabled(path.answerTimeLimitSeconds, {
      when: ({ valueOf }) => valueOf(path.noAnswerTimeLimit)
    });
    required(path.answerTimeLimitSeconds, { message: '回答時間を入力してください。' });
    min(path.answerTimeLimitSeconds, MIN_ANSWER_TIME_LIMIT_SECONDS, {
      message: `回答時間は ${MIN_ANSWER_TIME_LIMIT_SECONDS} 秒以上にしてください。`
    });
    max(path.answerTimeLimitSeconds, MAX_ANSWER_TIME_LIMIT_SECONDS, {
      message: `回答時間は ${MAX_ANSWER_TIME_LIMIT_SECONDS} 秒以内にしてください。`
    });
    validate(path.answerTimeLimitSeconds, ({ value }) => {
      const seconds = value();
      if (seconds == null || Number.isInteger(seconds)) {
        return null;
      }
      return {
        kind: 'integer',
        message: '回答時間は整数で入力してください。'
      };
    });
  });

  answerTimeLimitError(): string {
    return this.createForm.answerTimeLimitSeconds().errors()[0]?.message ?? '';
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.createForm().invalid() || this.submitting()) {
      this.createForm().markAsTouched();
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    try {
      await this.match.createRoom(
        this.model().playerName,
        Number(this.model().questionCount),
        this.model().noAnswerTimeLimit
          ? 0
          : Number(this.model().answerTimeLimitSeconds)
      );
      await this.router.navigate(['/online/lobby']);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'ルームを作成できませんでした。');
    } finally {
      this.submitting.set(false);
    }
  }
}

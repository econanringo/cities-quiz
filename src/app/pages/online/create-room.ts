import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatchService } from '../../services/match.service';

@Component({
  selector: 'app-create-room',
  imports: [
    FormField,
    RouterLink,
    MatButton,
    MatCard,
    MatCardContent,
    MatFormField,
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

  readonly model = signal({
    playerName: '',
    questionCount: '10'
  });

  readonly createForm = form(this.model, path => {
    required(path.playerName, { message: '名前を入力してください。' });
    maxLength(path.playerName, 20, { message: '名前は 20 文字以内にしてください。' });
    required(path.questionCount, { message: '問題数を選んでください。' });
  });

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.createForm().invalid() || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    try {
      await this.match.createRoom(
        this.model().playerName,
        Number(this.model().questionCount)
      );
      await this.router.navigate(['/online/lobby']);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'ルームを作成できませんでした。');
    } finally {
      this.submitting.set(false);
    }
  }
}

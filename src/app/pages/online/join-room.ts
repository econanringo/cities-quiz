import { afterNextRender, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { JOIN_ROOM_QUERY_PARAM, roomCodeFromQuery } from '../../online/share-url';
import { MatchService } from '../../services/match.service';

@Component({
  selector: 'app-join-room',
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
  templateUrl: './join-room.html',
  styleUrl: './online.scss'
})
export class JoinRoom {
  private readonly match = inject(MatchService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  readonly submitting = signal(false);
  readonly error = signal('');
  readonly invitedRoomCode = roomCodeFromQuery(
    this.route.snapshot.queryParamMap.get(JOIN_ROOM_QUERY_PARAM)
  );

  readonly model = signal({
    playerName: '',
    roomCode: this.invitedRoomCode
  });

  readonly joinForm = form(this.model, path => {
    required(path.playerName, { message: '名前を入力してください。' });
    maxLength(path.playerName, 20, { message: '名前は 20 文字以内にしてください。' });
    required(path.roomCode, { message: 'ルームコードを入力してください。' });
    maxLength(path.roomCode, 6, { message: 'ルームコードは 6 文字です。' });
  });

  constructor() {
    afterNextRender(() => {
      if (this.invitedRoomCode) {
        this.nameInput()?.nativeElement.focus();
      }
    });
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.joinForm().invalid() || this.submitting()) {
      return;
    }

    this.submitting.set(true);
    this.error.set('');

    try {
      await this.match.joinRoom(
        this.model().playerName,
        this.model().roomCode
      );
      await this.router.navigate(['/online/lobby']);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'ルームに参加できませんでした。');
    } finally {
      this.submitting.set(false);
    }
  }
}

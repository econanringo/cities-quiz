import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatList, MatListItem } from '@angular/material/list';
import { MatchService } from '../../services/match.service';

@Component({
  selector: 'app-lobby',
  imports: [
    RouterLink,
    MatButton,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardContent,
    MatList,
    MatListItem
  ],
  templateUrl: './lobby.html',
  styleUrl: './online.scss'
})
export class Lobby {
  readonly match = inject(MatchService);
  private readonly router = inject(Router);

  constructor() {
    effect(() => {
      const phase = this.match.phase();
      if (phase === 'playing' || phase === 'ended' || phase === 'connecting') {
        void this.router.navigate(['/online/match']);
      }
    });
  }

  async start(): Promise<void> {
    await this.match.startMatch();
  }

  async leave(): Promise<void> {
    this.match.leave();
    await this.router.navigate(['/']);
  }
}

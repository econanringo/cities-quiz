import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, ElementRef, inject, PLATFORM_ID, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { MatList, MatListItem } from '@angular/material/list';
import { formatAnswerTimeLimit } from '../../online/match-options';
import { buildJoinShareText, buildJoinShareUrl } from '../../online/share-url';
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
    MatIcon,
    MatList,
    MatListItem
  ],
  templateUrl: './lobby.html',
  styleUrl: './online.scss'
})
export class Lobby {
  readonly match = inject(MatchService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly shareUrlInput = viewChild<ElementRef<HTMLTextAreaElement>>('shareUrlInput');

  readonly copyStatus = signal('');

  readonly shareUrl = computed(() => {
    const roomCode = this.match.roomCode();
    if (!roomCode) {
      return '';
    }

    const origin = this.isBrowser ? this.document.location.origin : '';
    return buildJoinShareUrl(origin, roomCode);
  });

  constructor() {
    effect(() => {
      const phase = this.match.phase();
      if (phase === 'playing' || phase === 'ended' || phase === 'connecting') {
        void this.router.navigate(['/online/match']);
      }
    });
  }

  answerTimeLimitLabel(): string {
    return formatAnswerTimeLimit(this.match.answerTimeLimitSeconds());
  }

  selectShareUrl(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLTextAreaElement) {
      input.select();
    }
  }

  async copyShareUrl(): Promise<void> {
    const url = this.shareUrl();
    const clipboard = this.document.defaultView?.navigator.clipboard;
    if (!url) {
      return;
    }

    if (clipboard) {
      try {
        await clipboard.writeText(url);
        this.copyStatus.set('招待URLをコピーしました。');
        return;
      } catch {
        // Clipboard API can fail without a focused document or permission.
      }
    }

    if (this.copyWithFallback(url)) {
      this.copyStatus.set('招待URLをコピーしました。');
      return;
    }

    this.shareUrlInput()?.nativeElement.focus();
    this.shareUrlInput()?.nativeElement.select();
    this.copyStatus.set('コピーできませんでした。URLを選択してコピーしてください。');
  }

  private copyWithFallback(url: string): boolean {
    const textarea = this.document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    this.document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();

    let copied = false;
    try {
      copied = this.document.execCommand('copy');
    } catch {
      copied = false;
    }

    textarea.remove();
    return copied;
  }

  async shareInvite(): Promise<void> {
    const url = this.shareUrl();
    const navigator = this.document.defaultView?.navigator;
    if (!url || !navigator) {
      return;
    }

    if (typeof navigator.share === 'function') {
      const shareData = { text: buildJoinShareText(url) };
      if (!navigator.canShare || navigator.canShare(shareData)) {
        try {
          await navigator.share(shareData);
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') {
            return;
          }
        }
      }
    }

    await this.copyShareUrl();
  }

  async start(): Promise<void> {
    await this.match.startMatch();
  }

  async leave(): Promise<void> {
    this.match.leave();
    await this.router.navigate(['/']);
  }
}

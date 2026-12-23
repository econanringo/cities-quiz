import {
  Component,
  inject,
  PLATFORM_ID,
  signal
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

import { GameService } from '../../services/game.service';
import { MunicipalityService } from '../../services/municipality.service';

@Component({
  selector: 'app-solo',
  imports: [
    FormsModule,
    RouterLink,
    MatButton,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardContent,
    MatCardActions,
    MatFormField,
    MatLabel,
    MatInput,
    MatIcon,
    MatProgressBar,
    MatProgressSpinner
  ],
  templateUrl: './solo.html',
  styleUrl: './solo.scss'
})
export class Solo {

  readonly game = inject(GameService);

  private readonly municipalityService =
    inject(MunicipalityService);

  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly loading = signal(true);
  readonly error = signal('');

  constructor() {
    this.municipalityService.getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: questions => {
          // プリレンダー時に出題順を固定しないよう、開始はブラウザだけで行う
          if (!this.isBrowser) {
            return;
          }

          this.game.start(questions);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('データの読み込みに失敗しました。');
          this.loading.set(false);
        }
      });
  }
}

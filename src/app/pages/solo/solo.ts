import {
  Component,
  inject,
  signal
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { GameService } from '../../services/game.service';
import { MunicipalityService } from '../../services/municipality.service';

@Component({
  selector: 'app-solo',
  imports: [FormsModule, RouterLink],
  templateUrl: './solo.html',
  styleUrl: './solo.scss'
})
export class Solo {

  readonly game = inject(GameService);

  private readonly municipalityService =
    inject(MunicipalityService);

  readonly loading = signal(true);
  readonly error = signal('');

  constructor() {
    this.municipalityService.getAll()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: questions => {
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
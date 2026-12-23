import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

export type LegalKind = 'terms' | 'privacy' | 'cookie';

@Component({
  selector: 'app-legal',
  imports: [RouterLink],
  templateUrl: './legal.html',
  styleUrl: './legal.scss'
})
export class Legal {
  private readonly route = inject(ActivatedRoute);

  readonly kind = toSignal(
    this.route.data.pipe(map(data => readLegalKind(data['kind']))),
    { initialValue: readLegalKind(this.route.snapshot.data['kind']) }
  );

  readonly heading = computed(() => {
    switch (this.kind()) {
      case 'privacy':
        return 'プライバシーポリシー';
      case 'cookie':
        return 'クッキーポリシー';
      default:
        return '利用規約';
    }
  });
}

function readLegalKind(value: unknown): LegalKind {
  if (value === 'privacy' || value === 'cookie' || value === 'terms') {
    return value;
  }

  return 'terms';
}

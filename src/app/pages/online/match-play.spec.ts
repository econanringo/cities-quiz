import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { createMatchState, MatchState } from '../../online/match-engine';
import { MatchService } from '../../services/match.service';
import { MatchPlay } from './match-play';

describe('MatchPlay', () => {
  let fixture: ComponentFixture<MatchPlay>;
  let matchState: ReturnType<typeof signal<MatchState | null>>;
  let localPlayerId: ReturnType<typeof signal<string>>;

  const players = [
    { id: 'host', name: 'ホスト' },
    { id: 'guest', name: 'ゲスト' }
  ];

  beforeEach(async () => {
    matchState = signal<MatchState | null>(createMatchState(players, 5));
    localPlayerId = signal('host');

    await TestBed.configureTestingModule({
      imports: [MatchPlay],
      providers: [
        provideRouter([]),
        {
          provide: MatchService,
          useValue: {
            match: matchState,
            phase: signal('playing'),
            error: signal(''),
            hostLeft: signal(false),
            roomCode: signal('ABC123'),
            localPlayerId,
            municipalityCount: signal(800),
            isHost: () => localPlayerId() === 'host',
            pick: () => undefined,
            answer: () => undefined,
            continueRound: () => undefined,
            leave: () => undefined
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MatchPlay);
    await fixture.whenStable();
  });

  it('shows your turn while you pick a number', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('自分のターンです');
    expect(text).toContain('番号を指定してください。');
    expect(text).toContain('ホスト: 0点');
    expect(text).toContain('（あなた）');
  });

  it('shows the opponent turn while they pick a number', async () => {
    localPlayerId.set('guest');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent as string;
    const input = compiled.querySelector<HTMLInputElement>('#municipality-id');
    const button = compiled.querySelector<HTMLButtonElement>('button[type="submit"]');

    expect(text).toContain('相手のターンです');
    expect(text).toContain('ホストが番号を指定しています。');
    expect(input).toBeTruthy();
    expect(input?.disabled).toBe(true);
    expect(button?.disabled).toBe(true);
  });

  it('shows your turn while you answer', async () => {
    const state = createMatchState(players, 5);
    matchState.set({
      ...state,
      phase: 'answering',
      answererId: 'host',
      municipality: {
        id: 1,
        name: '相生市',
        readings: ['あいおいし'],
        prefectures: ['兵庫県']
      }
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent as string;
    const input = compiled.querySelector<HTMLInputElement>('#match-answer');

    expect(text).toContain('自分のターンです');
    expect(text).toContain('都道府県名を回答してください。');
    expect(input).toBeTruthy();
    expect(input?.disabled).toBe(false);
  });

  it('keeps the answer field visible and disabled while the opponent answers', async () => {
    const state = createMatchState(players, 5);
    localPlayerId.set('guest');
    matchState.set({
      ...state,
      phase: 'answering',
      answererId: 'host',
      municipality: {
        id: 1,
        name: '相生市',
        readings: ['あいおいし'],
        prefectures: ['兵庫県']
      }
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector<HTMLInputElement>('#match-answer');
    const button = compiled.querySelector<HTMLButtonElement>('button[type="submit"]');

    expect(compiled.textContent).toContain('相手のターンです');
    expect(input).toBeTruthy();
    expect(input?.disabled).toBe(true);
    expect(button?.disabled).toBe(true);
  });

  it('shows the remaining answer time when a limit is set', async () => {
    const state = createMatchState(players, 5, 10);
    matchState.set({
      ...state,
      phase: 'answering',
      answererId: 'host',
      answerRemainingMs: 10000,
      municipality: {
        id: 1,
        name: '相生市',
        readings: ['あいおいし'],
        prefectures: ['兵庫県']
      }
    });
    fixture.detectChanges();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('回答時間: 10秒');
    expect(text).toContain('残り');
    expect(text).toContain('秒');
  });
});

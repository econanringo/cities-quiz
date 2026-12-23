import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatchService } from '../../services/match.service';
import { Lobby } from './lobby';

describe('Lobby', () => {
  let fixture: ComponentFixture<Lobby>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Lobby],
      providers: [
        provideRouter([]),
        {
          provide: MatchService,
          useValue: {
            phase: signal('lobby'),
            roomCode: signal('ABC123'),
            questionCount: signal(10),
            answerTimeLimitSeconds: signal(0),
            error: signal(''),
            players: signal([
              { id: 'host', name: 'ホスト' },
              { id: 'guest', name: 'ゲスト' }
            ]),
            hostId: signal('host'),
            localPlayerId: signal('host'),
            isHost: () => true,
            startMatch: async () => undefined,
            leave: () => undefined
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Lobby);
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a share URL with the room code query', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const input = compiled.querySelector<HTMLTextAreaElement>('#share-url');

    expect(compiled.textContent).toContain('共有ボタンからLINEやXに送れます。');
    expect(compiled.textContent).toContain('URLを共有');
    expect(input?.value).toContain('/online/join?room=ABC123');
  });

  it('copies the share URL', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    });

    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(item => item.textContent?.includes('URLをコピー'));
    button?.click();
    await fixture.whenStable();

    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/online/join?room=ABC123'));
    expect(fixture.nativeElement.textContent).toContain('招待URLをコピーしました。');
  });

  it('opens the native share sheet with the invite URL in the text', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: share
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true
    });

    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')]
      .find(item => item.textContent?.includes('URLを共有'));
    button?.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledWith({
      text: expect.stringContaining('/online/join?room=ABC123')
    });
    expect(share.mock.calls[0]?.[0].text).toContain('市クイズの対戦に参加してください。');
  });
});

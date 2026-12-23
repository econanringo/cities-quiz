import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MatchService } from '../../services/match.service';
import { JoinRoom } from './join-room';

describe('JoinRoom', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'online/join', component: JoinRoom }]),
        {
          provide: MatchService,
          useValue: {
            joinRoom: async () => undefined
          }
        }
      ]
    }).compileComponents();
  });

  async function open(path: string): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(path, JoinRoom);
    return harness.routeNativeElement as HTMLElement;
  }

  it('prefills the room code from the query string', async () => {
    const compiled = await open('/online/join?room=abc234');
    const roomCode = compiled.querySelector<HTMLInputElement>('#room-code');

    expect(compiled.textContent).toContain('招待リンクから開いています。');
    expect(roomCode?.value).toBe('ABC234');
  });

  it('leaves the room code empty when the query is missing or invalid', async () => {
    const compiled = await open('/online/join?room=nope');
    const roomCode = compiled.querySelector<HTMLInputElement>('#room-code');

    expect(compiled.textContent).toContain('ホストから聞いたルームコードを入力してください。');
    expect(roomCode?.value).toBe('');
  });
});

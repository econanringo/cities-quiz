import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Municipality } from '../../models/municipality';
import { GameService } from '../../services/game.service';
import { Solo } from './solo';

const questions: Municipality[] = [
  { id: 1, name: '相生市', readings: ['あいおいし'], prefectures: ['兵庫県'] },
  { id: 2, name: '愛西市', readings: ['あいさいし'], prefectures: ['愛知県'] },
  { id: 3, name: '会津若松市', readings: ['あいづわかまつし'], prefectures: ['福島県'] }
];

describe('Solo', () => {
  let component: Solo;
  let fixture: ComponentFixture<Solo>;
  let http: HttpTestingController;
  let game: GameService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Solo],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(Solo);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    game = TestBed.inject(GameService);
    await fixture.whenStable();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    http.expectOne('data/municipalities.json').flush(questions);
    expect(component).toBeTruthy();
  });

  it('starts the game with shuffled questions in the browser', async () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);

    http.expectOne('data/municipalities.json').flush(questions);
    await fixture.whenStable();

    expect(component.loading()).toBe(false);
    expect(game.questions().map(question => question.id)).toEqual([2, 3, 1]);
    expect(game.currentQuestion()?.name).toBe('愛西市');
  });
});

describe('Solo server render', () => {
  it('keeps the loading state so prerender does not fix the question order', async () => {
    await TestBed.configureTestingModule({
      imports: [Solo],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(Solo);
    const http = TestBed.inject(HttpTestingController);
    const game = TestBed.inject(GameService);

    http.expectOne('data/municipalities.json').flush(questions);
    await fixture.whenStable();

    expect(fixture.componentInstance.loading()).toBe(true);
    expect(game.questions()).toEqual([]);
    http.verify();
  });
});

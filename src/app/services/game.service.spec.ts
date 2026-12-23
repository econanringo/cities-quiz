import { TestBed } from '@angular/core/testing';
import { Municipality } from '../models/municipality';
import { GameService, shuffleQuestions } from './game.service';

const questions: Municipality[] = [
  { id: 1, name: '相生市', readings: ['あいおいし'], prefectures: ['兵庫県'] },
  { id: 2, name: '愛西市', readings: ['あいさいし'], prefectures: ['愛知県'] },
  { id: 3, name: '会津若松市', readings: ['あいづわかまつし'], prefectures: ['福島県'] }
];

describe('GameService', () => {
  let service: GameService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GameService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('starts with a shuffled question order', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0);

    service.start(questions);

    expect(service.questions().map(question => question.id)).toEqual([2, 3, 1]);
    expect(service.currentQuestion()?.id).toBe(2);
  });

  it('keeps every question after shuffling', () => {
    service.start(questions);

    expect(service.questions().map(question => question.id).sort((a, b) => a - b))
      .toEqual([1, 2, 3]);
    expect(service.total()).toBe(3);
  });

  it('reshuffles questions on restart', () => {
    vi.spyOn(Math, 'random')
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.9);

    service.start(questions);
    const firstOrder = service.questions().map(question => question.id);

    service.restart();

    expect(service.questions().map(question => question.id)).not.toEqual(firstOrder);
    expect(service.currentIndex()).toBe(0);
    expect(service.score()).toBe(0);
  });
});

describe('shuffleQuestions', () => {
  it('does not mutate the original list', () => {
    const original = [...questions];

    shuffleQuestions(questions, () => 0);

    expect(questions).toEqual(original);
  });

  it('returns a permutation of the input', () => {
    const shuffled = shuffleQuestions(questions, () => 0.5);

    expect(shuffled.map(question => question.id).sort((a, b) => a - b))
      .toEqual([1, 2, 3]);
  });
});

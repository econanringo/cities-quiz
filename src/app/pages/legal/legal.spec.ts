import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { Legal } from './legal';

describe('Legal', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideRouter(routes)]
    }).compileComponents();
  });

  async function open(path: string): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(path, Legal);
    return harness.routeNativeElement as HTMLElement;
  }

  it('renders the terms of service', async () => {
    const compiled = await open('/terms');
    expect(compiled.querySelector('h1')?.textContent).toContain('利用規約');
    expect(compiled.textContent).toContain('市の名称から');
    expect(compiled.textContent).toContain('econanringo');
    expect(compiled.textContent).toContain('contact@econanringo.com');
    expect(compiled.querySelector('a[href="https://github.com/econanringo/municipality-quiz"]')).toBeTruthy();
  });

  it('renders the privacy policy', async () => {
    const compiled = await open('/privacy');
    expect(compiled.querySelector('h1')?.textContent).toContain('プライバシーポリシー');
    expect(compiled.textContent).toContain('表示名');
    expect(compiled.textContent).toContain('econanringo');
    expect(compiled.querySelector('a[href="mailto:contact@econanringo.com"]')).toBeTruthy();
  });

  it('renders the cookie policy', async () => {
    const compiled = await open('/cookie');
    expect(compiled.querySelector('h1')?.textContent).toContain('クッキーポリシー');
    expect(compiled.textContent).toContain('Google Tag Manager');
    expect(compiled.textContent).toContain('econanringo');
    expect(compiled.querySelector('a[href="mailto:contact@econanringo.com"]')).toBeTruthy();
  });
});

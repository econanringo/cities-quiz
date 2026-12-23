import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)]
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the home title', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    fixture.detectChanges();
    await router.navigateByUrl('/');
    await fixture.whenStable();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('市クイズ');
  });

  it('should link to the legal pages from the footer', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const links = [...compiled.querySelectorAll('.app-footer a')].map(link => ({
      href: link.getAttribute('href'),
      text: link.textContent?.trim()
    }));

    expect(links).toEqual([
      { href: '/terms', text: '利用規約' },
      { href: '/privacy', text: 'プライバシーポリシー' },
      { href: '/cookie', text: 'クッキーポリシー' }
    ]);
    expect(compiled.querySelector('.copyright')?.textContent?.trim()).toBe('© 2026 econanringo');
  });
});

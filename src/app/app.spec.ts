import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app shell', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should hide navigation sidebar when unauthenticated', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement;
    expect(compiled instanceof HTMLElement).toBe(true);
    if (compiled instanceof HTMLElement) {
      expect(compiled.querySelector('mat-sidenav')).toBeNull();
    }
  });

  it('should render navigation with club name when authenticated', async () => {
    const auth = TestBed.inject(AuthService);
    auth.switchToHeadAdmin();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement;
    expect(compiled instanceof HTMLElement).toBe(true);
    if (compiled instanceof HTMLElement) {
      expect(compiled.querySelector('mat-sidenav')).not.toBeNull();
      expect(compiled.textContent).toContain('Сонсуквон');
      expect(compiled.textContent).toContain('Групи');
      expect(compiled.textContent).toContain('Кращий спортсмен сезону');
    }
  });
});

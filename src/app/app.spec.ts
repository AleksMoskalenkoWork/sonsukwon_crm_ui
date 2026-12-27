import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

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

  it('should create the app root', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should hide navigation sidebar when unauthenticated', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement;
    expect(router.url.startsWith('/login')).toBe(true);
    expect(compiled instanceof HTMLElement).toBe(true);
    if (compiled instanceof HTMLElement) {
      expect(compiled.querySelector('mat-sidenav')).toBeNull();
    }
  });

  it('should render navigation with club name when authenticated', async () => {
    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    auth.switchToHeadAdmin();
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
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

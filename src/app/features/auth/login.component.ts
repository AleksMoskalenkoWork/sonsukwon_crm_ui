import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService, DEMO_ACCOUNTS, DemoAccount } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
  ],
  template: `
    <main class="login-page">
      <mat-card class="login-card" appearance="outlined">
        <div class="login-brand">
          <div class="brand-emblem" aria-hidden="true">ITF</div>
          <div>
            <h1 class="login-title">Сонсуквон CRM</h1>
            <p class="login-subtitle">Система управління клубом Taekwondo ITF</p>
          </div>
        </div>

        <form [formGroup]="form" class="login-form" (ngSubmit)="submit()">
          @if (errorMessage()) {
            <div class="error-banner" role="alert">
              <mat-icon aria-hidden="true">error_outline</mat-icon>
              <span>{{ errorMessage() }}</span>
            </div>
          }

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Email</mat-label>
            <mat-icon matPrefix aria-hidden="true">mail_outline</mat-icon>
            <input
              matInput
              type="email"
              formControlName="email"
              autocomplete="username"
              placeholder="admin@sonsukwon.ua"
            />
            @if (form.controls.email.hasError('required')) {
              <mat-error>Введіть email</mat-error>
            } @else if (form.controls.email.hasError('email')) {
              <mat-error>Некоректний формат email</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Пароль</mat-label>
            <mat-icon matPrefix aria-hidden="true">lock_outline</mat-icon>
            <input
              matInput
              [type]="hidePassword() ? 'password' : 'text'"
              formControlName="password"
              autocomplete="current-password"
            />
            <button
              mat-icon-button
              matSuffix
              type="button"
              (click)="togglePasswordVisibility()"
              [attr.aria-label]="hidePassword() ? 'Показати пароль' : 'Сховати пароль'"
              [attr.aria-pressed]="!hidePassword()"
            >
              <mat-icon aria-hidden="true">
                {{ hidePassword() ? 'visibility' : 'visibility_off' }}
              </mat-icon>
            </button>
            @if (form.controls.password.hasError('required')) {
              <mat-error>Введіть пароль</mat-error>
            }
          </mat-form-field>

          <button mat-flat-button type="submit" class="submit-btn">
            <mat-icon aria-hidden="true">login</mat-icon>
            Увійти
          </button>
        </form>

        <mat-divider />

        <section class="demo-section" aria-label="Демо-акаунти для швидкого входу">
          <h2 class="demo-title">Демо-акаунти для швидкого входу</h2>
          <div class="demo-list">
            @for (account of demoAccounts; track account.email) {
              <button
                mat-stroked-button
                type="button"
                class="demo-btn"
                (click)="quickLogin(account)"
              >
                <mat-icon aria-hidden="true">
                  {{ account.user.role === 'head_admin' ? 'admin_panel_settings' : 'sports_martial_arts' }}
                </mat-icon>
                <span class="demo-btn-text">
                  <span class="demo-name">{{ account.user.name }}</span>
                  <span class="demo-meta">{{ account.user.title }} · {{ account.email }} / {{ account.password }}</span>
                </span>
              </button>
            }
          </div>
        </section>
      </mat-card>
    </main>
  `,
  styles: `
    .login-page {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      background: linear-gradient(135deg, #0f2544 0%, #1c3a66 55%, #274c82 100%);
    }

    .login-card {
      width: 100%;
      max-width: 480px;
      padding: 28px 28px 22px;
      border-radius: 18px;
      display: flex;
      flex-direction: column;
      gap: 20px;
      background: var(--crm-surface);
      box-shadow: 0 20px 50px rgba(8, 22, 42, 0.35);
    }

    .login-brand {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .brand-emblem {
      width: 52px;
      height: 52px;
      border-radius: 14px;
      background: linear-gradient(135deg, #2563eb, #dc2626);
      color: #ffffff;
      font-weight: 800;
      font-size: 1.05rem;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .login-title {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 700;
      color: var(--crm-navy);
      line-height: 1.2;
    }

    .login-subtitle {
      margin: 2px 0 0;
      font-size: 0.875rem;
      color: var(--crm-text-muted);
    }

    .login-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .error-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--crm-danger-bg);
      color: var(--crm-danger-fg);
      font-size: 0.875rem;
      font-weight: 500;
      margin-bottom: 4px;
    }

    .submit-btn {
      height: 46px;
      font-size: 0.95rem;
      font-weight: 600;
      margin-top: 4px;
      --mat-button-filled-container-color: var(--crm-navy);
      --mat-button-filled-label-text-color: #ffffff;
    }

    .demo-section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .demo-title {
      margin: 0;
      font-size: 0.82rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--crm-text-muted);
    }

    .demo-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .demo-btn {
      height: auto;
      padding: 8px 12px;
      justify-content: flex-start;
      text-align: left;
    }

    .demo-btn-text {
      display: flex;
      flex-direction: column;
      line-height: 1.3;
    }

    .demo-name {
      font-size: 0.875rem;
      font-weight: 600;
      color: var(--crm-text);
    }

    .demo-meta {
      font-size: 0.74rem;
      color: var(--crm-text-muted);
      font-weight: 400;
    }

    @media (max-width: 480px) {
      .login-card {
        padding: 20px 16px;
      }
    }
  `,
})
export class LoginComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly demoAccounts = DEMO_ACCOUNTS;
  protected readonly hidePassword = signal(true);
  protected readonly errorMessage = signal('');

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected togglePasswordVisibility(): void {
    this.hidePassword.update((hidden) => !hidden);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    const res = this.auth.login(email, password);
    if (!res.ok) {
      this.errorMessage.set(res.error ?? 'Помилка входу.');
      return;
    }
    this.errorMessage.set('');
    void this.navigateAfterLogin();
  }

  protected quickLogin(account: DemoAccount): void {
    this.form.setValue({
      email: account.email,
      password: account.password,
    });
    this.submit();
  }

  private async navigateAfterLogin(): Promise<void> {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    const safeUrl =
      returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//') && !returnUrl.startsWith('/login')
        ? returnUrl
        : '/dashboard';
    await this.router.navigateByUrl(safeUrl);
  }
}

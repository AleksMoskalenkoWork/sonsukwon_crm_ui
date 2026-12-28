import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthService } from '../../core/services/auth.service';

const passwordsMatchValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const next: unknown = group.get('newPassword')?.value;
  const confirm: unknown = group.get('confirmPassword')?.value;
  if (typeof next !== 'string' || typeof confirm !== 'string' || !next || !confirm) {
    return null;
  }
  return next === confirm ? null : { passwordMismatch: true };
};

@Component({
  selector: 'app-profile-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
  ],
  template: `
    <h2 mat-dialog-title>Редагування профілю</h2>
    <mat-dialog-content class="profile-dialog-content">
      <section class="profile-section" aria-labelledby="profile-personal-heading">
        <h3 id="profile-personal-heading" class="section-title">Особисті дані</h3>

        <form [formGroup]="profileForm" class="profile-form" (ngSubmit)="saveProfile()">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Email</mat-label>
            <mat-icon matPrefix aria-hidden="true">mail_outline</mat-icon>
            <input matInput type="email" [value]="auth.currentAccount()?.email ?? ''" disabled />
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>ПІБ</mat-label>
            <mat-icon matPrefix aria-hidden="true">person_outline</mat-icon>
            <input matInput type="text" formControlName="fullName" />
            @if (profileForm.controls.fullName.hasError('required')) {
              <mat-error>Вкажіть ПІБ</mat-error>
            } @else if (profileForm.controls.fullName.hasError('minlength')) {
              <mat-error>Щонайменше 2 символи</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Посада / титул</mat-label>
            <mat-icon matPrefix aria-hidden="true">badge</mat-icon>
            <input matInput type="text" formControlName="title" />
          </mat-form-field>

          @if (profileError()) {
            <div class="error-banner" role="alert">
              <mat-icon aria-hidden="true">error_outline</mat-icon>
              <span>{{ profileError() }}</span>
            </div>
          }

          <div class="section-actions">
            <button
              mat-flat-button
              type="submit"
              [disabled]="profileForm.invalid || savingProfile()"
            >
              <mat-icon aria-hidden="true">save</mat-icon>
              {{ savingProfile() ? 'Збереження…' : 'Зберегти дані' }}
            </button>
          </div>
        </form>
      </section>

      <mat-divider />

      <section class="profile-section" aria-labelledby="profile-password-heading">
        <h3 id="profile-password-heading" class="section-title">Зміна пароля</h3>

        <form [formGroup]="passwordForm" class="profile-form" (ngSubmit)="savePassword()">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Новий пароль</mat-label>
            <mat-icon matPrefix aria-hidden="true">lock_outline</mat-icon>
            <input
              matInput
              [type]="hidePassword() ? 'password' : 'text'"
              formControlName="newPassword"
              autocomplete="new-password"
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
            @if (passwordForm.controls.newPassword.hasError('required')) {
              <mat-error>Введіть новий пароль</mat-error>
            } @else if (passwordForm.controls.newPassword.hasError('minlength')) {
              <mat-error>Щонайменше 6 символів</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Підтвердження пароля</mat-label>
            <mat-icon matPrefix aria-hidden="true">lock_reset</mat-icon>
            <input
              matInput
              [type]="hidePassword() ? 'password' : 'text'"
              formControlName="confirmPassword"
              autocomplete="new-password"
            />
            @if (passwordForm.controls.confirmPassword.hasError('required')) {
              <mat-error>Підтвердіть новий пароль</mat-error>
            }
          </mat-form-field>

          @if (
            passwordForm.hasError('passwordMismatch') &&
            passwordForm.controls.confirmPassword.touched
          ) {
            <div class="error-banner" role="alert">
              <mat-icon aria-hidden="true">error_outline</mat-icon>
              <span>Паролі не співпадають.</span>
            </div>
          }

          @if (passwordError()) {
            <div class="error-banner" role="alert">
              <mat-icon aria-hidden="true">error_outline</mat-icon>
              <span>{{ passwordError() }}</span>
            </div>
          }

          <div class="section-actions">
            <button
              mat-stroked-button
              type="submit"
              [disabled]="passwordForm.invalid || savingPassword()"
            >
              <mat-icon aria-hidden="true">key</mat-icon>
              {{ savingPassword() ? 'Оновлення…' : 'Змінити пароль' }}
            </button>
          </div>
        </form>
      </section>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Закрити</button>
    </mat-dialog-actions>
  `,
  styles: `
    .profile-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding-top: 8px;
      min-width: min(100%, 440px);
    }

    .profile-section {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .section-title {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: var(--crm-navy);
    }

    .profile-form {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .section-actions {
      display: flex;
      justify-content: flex-end;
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
    }
  `,
})
export class ProfileDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly auth = inject(AuthService);
  protected readonly hidePassword = signal(true);
  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);
  protected readonly profileError = signal('');
  protected readonly passwordError = signal('');

  protected readonly profileForm = this.fb.group({
    fullName: [
      this.auth.currentAccount()?.fullName ?? '',
      [Validators.required, Validators.minLength(2)],
    ],
    title: [this.auth.currentAccount()?.title ?? ''],
  });

  protected readonly passwordForm = this.fb.group(
    {
      newPassword: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  protected togglePasswordVisibility(): void {
    this.hidePassword.update((hidden) => !hidden);
  }

  protected async saveProfile(): Promise<void> {
    if (this.savingProfile()) {
      return;
    }
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    this.savingProfile.set(true);
    this.profileError.set('');
    try {
      const { fullName, title } = this.profileForm.getRawValue();
      const res = await this.auth.updateProfile({ fullName, title });
      if (!res.ok) {
        this.profileError.set(res.error ?? 'Не вдалося оновити профіль.');
        return;
      }
      this.profileForm.patchValue({
        fullName: fullName.trim(),
        title: title.trim(),
      });
      this.snackBar.open('Профіль оновлено.', 'OK', { duration: 3000 });
    } finally {
      this.savingProfile.set(false);
    }
  }

  protected async savePassword(): Promise<void> {
    if (this.savingPassword()) {
      return;
    }
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    this.savingPassword.set(true);
    this.passwordError.set('');
    try {
      const { newPassword } = this.passwordForm.getRawValue();
      const res = await this.auth.updatePassword(newPassword);
      if (!res.ok) {
        this.passwordError.set(res.error ?? 'Не вдалося змінити пароль.');
        return;
      }
      this.passwordForm.reset({ newPassword: '', confirmPassword: '' });
      this.snackBar.open('Пароль успішно змінено.', 'OK', { duration: 3000 });
    } finally {
      this.savingPassword.set(false);
    }
  }
}

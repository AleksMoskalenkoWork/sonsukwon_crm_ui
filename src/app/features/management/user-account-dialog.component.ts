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
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { UserAccount } from '../../core/models/rbac.model';
import { CrmStoreService } from '../../core/services/crm-store.service';
import { RbacStoreService, UserAccountPayload } from '../../core/services/rbac-store.service';

export interface UserAccountDialogData {
  readonly account: UserAccount | null;
}

function optionalMinLength(min: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    if (typeof value !== 'string' || value.length === 0) {
      return null;
    }
    return value.length >= min
      ? null
      : { minlength: { requiredLength: min, actualLength: value.length } };
  };
}

@Component({
  selector: 'app-user-account-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ data.account ? 'Редагування користувача' : 'Новий користувач' }}
    </h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>ПІБ користувача</mat-label>
          <input matInput formControlName="name" placeholder="Наприклад: Олена Петренко" />
          @if (
            form.controls.name.hasError('required') || form.controls.name.hasError('minlength')
          ) {
            <mat-error>Вкажіть ПІБ (мін. 2 символи)</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Посада / опис</mat-label>
          <input matInput formControlName="title" placeholder="Наприклад: Адміністратор залу" />
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Email</mat-label>
            <input matInput type="email" formControlName="email" placeholder="user@sonsukwon.ua" />
            @if (
              form.controls.email.hasError('required') || form.controls.email.hasError('email')
            ) {
              <mat-error>Вкажіть коректний email</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>
              {{ data.account ? 'Новий пароль (необовʼязково)' : 'Пароль' }}
            </mat-label>
            <input
              matInput
              [type]="hidePassword() ? 'password' : 'text'"
              formControlName="password"
            />
            <button
              mat-icon-button
              matSuffix
              type="button"
              (click)="hidePassword.update((v) => !v)"
              [attr.aria-label]="hidePassword() ? 'Показати пароль' : 'Сховати пароль'"
            >
              <mat-icon aria-hidden="true">
                {{ hidePassword() ? 'visibility' : 'visibility_off' }}
              </mat-icon>
            </button>
            @if (data.account) {
              <mat-hint>Залиште порожнім, щоб не змінювати пароль</mat-hint>
            }
            @if (
              form.controls.password.hasError('required') ||
              form.controls.password.hasError('minlength')
            ) {
              <mat-error>Мін. 6 символів</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Модель керування</mat-label>
          <mat-select formControlName="roleModelId">
            @for (model of rbacStore.roleModels(); track model.id) {
              <mat-option [value]="model.id">{{ model.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Прив'язка до тренера (для фільтру «свої групи / учні»)</mat-label>
          <mat-select formControlName="coachId">
            <mat-option value="">Без прив'язки до тренера</mat-option>
            @for (coach of store.coaches(); track coach.id) {
              <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-slide-toggle formControlName="active">
          Активний обліковий запис (дозволено вхід у систему)
        </mat-slide-toggle>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        {{ data.account ? 'Зберегти зміни' : 'Створити користувача' }}
      </button>
    </mat-dialog-actions>
  `,
})
export class UserAccountDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<UserAccountDialogComponent, UserAccountPayload>);

  protected readonly data = inject<UserAccountDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(CrmStoreService);
  protected readonly rbacStore = inject(RbacStoreService);
  protected readonly hidePassword = signal(true);

  protected readonly form = this.fb.group({
    name: [this.data.account?.name ?? '', [Validators.required, Validators.minLength(2)]],
    title: [this.data.account?.title ?? ''],
    email: [this.data.account?.email ?? '', [Validators.required, Validators.email]],
    password: [
      '',
      this.data.account ? [optionalMinLength(6)] : [Validators.required, Validators.minLength(6)],
    ],
    roleModelId: [
      this.data.account?.roleModelId ?? this.rbacStore.roleModels()[0]?.id ?? '',
      [Validators.required],
    ],
    coachId: [this.data.account?.coachId ?? ''],
    active: [this.data.account?.active ?? true],
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      name: raw.name,
      title: raw.title,
      email: raw.email,
      password: raw.password.length > 0 ? raw.password : undefined,
      roleModelId: raw.roleModelId,
      coachId: raw.coachId ? raw.coachId : null,
      active: raw.active,
    });
  }
}

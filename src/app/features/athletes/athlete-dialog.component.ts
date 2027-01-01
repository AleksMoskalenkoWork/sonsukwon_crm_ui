import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { BELT_DEFINITIONS, BeltRank } from '../../core/models/belt.model';
import { Athlete } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { AthletePayload, CrmStoreService } from '../../core/services/crm-store.service';
import { BeltBadgeComponent } from '../../shared/components/belt-badge/belt-badge.component';

export interface AthleteDialogData {
  readonly athlete: Athlete | null;
}

@Component({
  selector: 'app-athlete-dialog',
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
    BeltBadgeComponent,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ data.athlete ? 'Редагування профілю спортсмена' : 'Новий спортсмен' }}
    </h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        @if (!auth.canChangeBelt() || !auth.canReassignAthleteCoach()) {
          <div class="role-notice role-notice-warn">
            <mat-icon aria-hidden="true">lock</mat-icon>
            <span>
              {{
                data.athlete
                  ? 'Поля, обмежені вашою моделлю керування (пояс і/або тренер), заблоковані для редагування.'
                  : 'Обмежені поля автоматично встановлюються за правилами вашої моделі керування.'
              }}
            </span>
          </div>
        }

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>ПІБ спортсмена</mat-label>
          <input matInput formControlName="fullName" placeholder="Наприклад: Артем Мельник" />
          @if (form.controls.fullName.hasError('required')) {
            <mat-error>Вкажіть ПІБ спортсмена</mat-error>
          } @else if (form.controls.fullName.hasError('minlength')) {
            <mat-error>Щонайменше 2 символи</mat-error>
          }
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дата народження</mat-label>
            <input matInput type="date" formControlName="birthDate" />
            @if (form.controls.birthDate.hasError('required')) {
              <mat-error>Оберіть дату народження</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Вага (кг)</mat-label>
            <input matInput type="number" step="0.5" formControlName="weightKg" />
            @if (form.controls.weightKg.invalid) {
              <mat-error>Вкажіть вагу від 10 до 180 кг</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="belt-preview-row">
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Пояс (куп / дан)</mat-label>
            <mat-select formControlName="beltRank">
              @for (belt of belts; track belt.rank) {
                <mat-option [value]="belt.rank">{{ belt.label }} — {{ belt.colorName }}</mat-option>
              }
            </mat-select>
            @if (!auth.canChangeBelt()) {
              <mat-hint>Зміна поясу недоступна для вашої моделі керування</mat-hint>
            }
          </mat-form-field>
          <div class="preview-chip">
            <app-belt-badge [rank]="previewBelt()" />
          </div>
        </div>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Тренер</mat-label>
            <mat-select formControlName="coachId">
              @for (coach of store.coaches(); track coach.id) {
                <mat-option [value]="coach.id">{{ coach.fullName }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Телефон (батьки / спортсмен)</mat-label>
            <input matInput formControlName="phone" placeholder="+380 ..." />
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Примітки</mat-label>
          <textarea
            matInput
            rows="2"
            formControlName="notes"
            placeholder="Група, особливості, допуски"
          ></textarea>
        </mat-form-field>

        <mat-slide-toggle formControlName="active"> Активний член клубу </mat-slide-toggle>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        {{ data.athlete ? 'Зберегти зміни' : 'Додати спортсмена' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .belt-preview-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .preview-chip {
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--crm-surface-alt);
      border: 1px solid var(--crm-border);
      display: inline-flex;
      width: fit-content;
      margin-bottom: 6px;
    }
  `,
})
export class AthleteDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<AthleteDialogComponent, AthletePayload>);

  protected readonly data = inject<AthleteDialogData>(MAT_DIALOG_DATA);
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(CrmStoreService);
  protected readonly belts = BELT_DEFINITIONS;

  protected readonly form = this.fb.group({
    fullName: [this.data.athlete?.fullName ?? '', [Validators.required, Validators.minLength(2)]],
    birthDate: [this.data.athlete?.birthDate ?? '2014-01-01', [Validators.required]],
    weightKg: [
      this.data.athlete?.weightKg ?? 35,
      [Validators.required, Validators.min(10), Validators.max(180)],
    ],
    beltRank: this.fb.control<BeltRank>(
      {
        value: this.data.athlete?.beltRank ?? '10_gup',
        disabled: !this.auth.canChangeBelt(),
      },
      [Validators.required],
    ),
    coachId: this.fb.control<string>(
      {
        value:
          this.data.athlete?.coachId ??
          this.auth.currentCoachId() ??
          this.store.coaches()[0]?.id ??
          '',
        disabled: !this.auth.canReassignAthleteCoach(),
      },
      [Validators.required],
    ),
    phone: [this.data.athlete?.phone ?? ''],
    notes: [this.data.athlete?.notes ?? ''],
    active: [this.data.athlete?.active ?? true],
  });

  protected readonly previewBelt = toSignal(this.form.controls.beltRank.valueChanges, {
    initialValue: this.form.controls.beltRank.getRawValue(),
  });

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      fullName: raw.fullName,
      birthDate: raw.birthDate,
      weightKg: Number(raw.weightKg),
      beltRank: raw.beltRank,
      coachId: raw.coachId,
      phone: raw.phone,
      notes: raw.notes,
      active: raw.active,
    });
  }
}

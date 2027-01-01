import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { CompetitionDiscipline } from '../../core/models/crm.models';
import { AuthService } from '../../core/services/auth.service';
import { ApplicationPayload, CrmStoreService } from '../../core/services/crm-store.service';
import { ALL_DISCIPLINES } from '../../core/utils/scoring.util';

export interface ApplicationDialogData {
  readonly defaultCompetitionId: string | null;
}

@Component({
  selector: 'app-application-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>Подати заявку на турнір</h2>
    <mat-dialog-content>
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        @if (!auth.isHeadAdmin()) {
          <div class="role-notice">
            <mat-icon aria-hidden="true">info</mat-icon>
            <span
              >Доступні лише ваші активні спортсмени. Після подачі заявку підтверджує Головний
              адмін.</span
            >
          </div>
        }

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Турнір</mat-label>
          <mat-select formControlName="competitionId">
            @for (comp of openCompetitions(); track comp.id) {
              <mat-option [value]="comp.id">{{ comp.name }} ({{ comp.startDate }})</mat-option>
            }
          </mat-select>
          @if (form.controls.competitionId.hasError('required')) {
            <mat-error>Оберіть турнір</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Спортсмен</mat-label>
          <mat-select formControlName="athleteId" (selectionChange)="onAthleteChange($event.value)">
            @for (athlete of eligibleAthletes(); track athlete.id) {
              <mat-option [value]="athlete.id">
                {{ athlete.fullName }} · {{ athlete.weightKg }} кг
              </mat-option>
            }
          </mat-select>
          @if (eligibleAthletes().length === 0) {
            <mat-hint>Немає активних спортсменів для подачі заявки</mat-hint>
          }
          @if (form.controls.athleteId.hasError('required')) {
            <mat-error>Оберіть спортсмена</mat-error>
          }
        </mat-form-field>

        <div class="form-row-2">
          <mat-form-field appearance="outline">
            <mat-label>Дисципліни</mat-label>
            <mat-select formControlName="disciplines" multiple>
              @for (item of disciplines; track item.value) {
                <mat-option [value]="item.value">{{ item.label }}</mat-option>
              }
            </mat-select>
            @if (form.controls.disciplines.hasError('required')) {
              <mat-error>Оберіть хоча б одну дисципліну</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Заявлена вага (кг)</mat-label>
            <input matInput type="number" step="0.5" formControlName="weightKg" />
            @if (form.controls.weightKg.invalid) {
              <mat-error>Вкажіть вагу від 10 до 180 кг</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Коментар</mat-label>
          <textarea
            matInput
            rows="2"
            formControlName="comment"
            placeholder="Побажання щодо категорії або допуску"
          ></textarea>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button
        mat-flat-button
        type="button"
        [disabled]="
          form.invalid || eligibleAthletes().length === 0 || openCompetitions().length === 0
        "
        (click)="save()"
      >
        Подати заявку
      </button>
    </mat-dialog-actions>
  `,
})
export class ApplicationDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<ApplicationDialogComponent, ApplicationPayload>);

  protected readonly data = inject<ApplicationDialogData>(MAT_DIALOG_DATA);
  protected readonly store = inject(CrmStoreService);
  protected readonly auth = inject(AuthService);
  protected readonly disciplines = ALL_DISCIPLINES;

  protected readonly openCompetitions = computed(() =>
    this.store
      .competitions()
      .filter((comp) => comp.status !== 'completed')
      .sort((a, b) => a.startDate.localeCompare(b.startDate)),
  );

  protected readonly eligibleAthletes = computed(() =>
    this.store
      .athletes()
      .filter((athlete) => this.auth.canSubmitApplicationFor(athlete))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk')),
  );

  protected readonly form = this.fb.group({
    competitionId: [
      this.data.defaultCompetitionId ?? this.openCompetitions()[0]?.id ?? '',
      [Validators.required],
    ],
    athleteId: [this.eligibleAthletes()[0]?.id ?? '', [Validators.required]],
    disciplines: this.fb.control<CompetitionDiscipline[]>(['sparring'], [Validators.required]),
    weightKg: [
      this.eligibleAthletes()[0]?.weightKg ?? 35,
      [Validators.required, Validators.min(10), Validators.max(180)],
    ],
    comment: [''],
  });

  protected onAthleteChange(athleteId: string): void {
    const athlete = this.store.getAthleteById(athleteId);
    if (athlete) {
      this.form.controls.weightKg.setValue(athlete.weightKg);
    }
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      competitionId: raw.competitionId,
      athleteId: raw.athleteId,
      disciplines: raw.disciplines,
      weightKg: Number(raw.weightKg),
      comment: raw.comment,
    });
  }
}

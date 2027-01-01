import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import {
  AttendanceEditPeriod,
  cloneRolePermissions,
  ConfigurableModuleId,
  createCoachDefaultPermissions,
  createEmptyPermissions,
  createFullOperationalPermissions,
  createSeniorCoachPermissions,
  CRM_MODULE_CATALOG,
  DataScope,
  RoleModel,
  RoleModulePermissions,
} from '../../core/models/rbac.model';
import { RoleModelPayload } from '../../core/services/rbac-store.service';

export interface RoleModelDialogData {
  readonly roleModel: RoleModel | null;
}

@Component({
  selector: 'app-role-model-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatCheckboxModule,
    MatButtonModule,
    MatIconModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ data.roleModel ? 'Налаштування моделі керування' : 'Нова модель керування' }}
    </h2>
    <mat-dialog-content class="role-dialog-content">
      <form [formGroup]="form" class="dialog-form" (ngSubmit)="save()">
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Назва моделі керування</mat-label>
          <input matInput formControlName="name" placeholder="Наприклад: Тренер початкових груп" />
          @if (
            form.controls.name.hasError('required') || form.controls.name.hasError('minlength')
          ) {
            <mat-error>Вкажіть назву моделі (мін. 2 символи)</mat-error>
          }
        </mat-form-field>

        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Опис призначення</mat-label>
          <textarea
            matInput
            rows="2"
            formControlName="description"
            placeholder="Короткий опис прав доступу та обмежень для цієї ролі"
          ></textarea>
        </mat-form-field>

        <div class="presets-bar" role="group" aria-label="Швидкі шаблони прав">
          <span class="presets-label">Шаблон:</span>
          <button mat-stroked-button type="button" (click)="applyPreset('coach')">
            Мінімальний тренер
          </button>
          <button mat-stroked-button type="button" (click)="applyPreset('senior')">
            Старший тренер
          </button>
          <button mat-stroked-button type="button" (click)="applyPreset('full')">Усі модулі</button>
          <button mat-stroked-button type="button" (click)="applyPreset('empty')">
            Очистити все
          </button>
        </div>

        <div class="modules-list">
          @for (mod of moduleCatalog; track mod.id) {
            <section class="module-card" [class.module-card-enabled]="isModuleEnabled(mod.id)">
              <div class="module-header">
                <div class="module-heading">
                  <mat-icon class="module-icon" aria-hidden="true">{{ mod.icon }}</mat-icon>
                  <div>
                    <div class="module-title">{{ mod.label }}</div>
                    <div class="module-desc">{{ mod.description }}</div>
                  </div>
                </div>
                <mat-slide-toggle
                  [checked]="isModuleEnabled(mod.id)"
                  (change)="setModuleEnabled(mod.id, $event.checked)"
                  [aria-label]="'Доступ до модуля: ' + mod.label"
                >
                  {{ isModuleEnabled(mod.id) ? 'Увімкнено' : 'Вимкнено' }}
                </mat-slide-toggle>
              </div>

              @if (isModuleEnabled(mod.id)) {
                <div class="module-body">
                  @switch (mod.id) {
                    @case ('groups') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість груп</mat-label>
                          <mat-select
                            [value]="permissions().groups.groupsScope"
                            (selectionChange)="patchGroups({ groupsScope: asScope($event.value) })"
                          >
                            <mat-option value="own">Тільки свої групи</mat-option>
                            <mat-option value="all">Усі групи клубу</mat-option>
                          </mat-select>
                        </mat-form-field>

                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість учнів у групі</mat-label>
                          <mat-select
                            [value]="permissions().groups.studentsScope"
                            (selectionChange)="
                              patchGroups({ studentsScope: asScope($event.value) })
                            "
                          >
                            <mat-option value="own">Тільки свої учні</mat-option>
                            <mat-option value="all">Усі учні групи</mat-option>
                          </mat-select>
                        </mat-form-field>

                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Період відмітки присутності</mat-label>
                          <mat-select
                            [value]="permissions().groups.attendancePeriod"
                            [disabled]="!permissions().groups.markAttendance"
                            (selectionChange)="
                              patchGroups({ attendancePeriod: asPeriod($event.value) })
                            "
                          >
                            <mat-option value="current_month">Тільки поточний місяць</mat-option>
                            <mat-option value="any_month">Будь-який місяць</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>

                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().groups.markAttendance"
                          (change)="patchGroups({ markAttendance: $event.checked })"
                        >
                          Відмічати присутність
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().groups.editAmounts"
                          (change)="patchGroups({ editAmounts: $event.checked })"
                        >
                          Ручне редагування сум
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().groups.manageGroups"
                          (change)="patchGroups({ manageGroups: $event.checked })"
                        >
                          Створювати / редагувати / видаляти групи
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().groups.viewReport"
                          (change)="patchGroups({ viewReport: $event.checked })"
                        >
                          Переглядати загальний звіт
                        </mat-checkbox>
                      </div>
                    }

                    @case ('dashboard') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Область показників</mat-label>
                          <mat-select
                            [value]="permissions().dashboard.scope"
                            (selectionChange)="patchDashboard({ scope: asScope($event.value) })"
                          >
                            <mat-option value="own">Лише власні спортсмени</mat-option>
                            <mat-option value="all">Увесь клуб</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>
                    }

                    @case ('athletes') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість спортсменів</mat-label>
                          <mat-select
                            [value]="permissions().athletes.scope"
                            (selectionChange)="patchAthletes({ scope: asScope($event.value) })"
                          >
                            <mat-option value="own">Тільки свої спортсмени</mat-option>
                            <mat-option value="all">Усі спортсмени клубу</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>

                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().athletes.create"
                          (change)="patchAthletes({ create: $event.checked })"
                        >
                          Додавати спортсменів
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().athletes.edit"
                          (change)="patchAthletes({ edit: $event.checked })"
                        >
                          Редагувати анкети
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().athletes.changeBelt"
                          (change)="patchAthletes({ changeBelt: $event.checked })"
                        >
                          Змінювати пояс
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().athletes.reassignCoach"
                          (change)="patchAthletes({ reassignCoach: $event.checked })"
                        >
                          Змінювати тренера
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().athletes.delete"
                          (change)="patchAthletes({ delete: $event.checked })"
                        >
                          Видаляти спортсменів
                        </mat-checkbox>
                      </div>
                    }

                    @case ('coaches') {
                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().coaches.viewRatings"
                          (change)="patchCoaches({ viewRatings: $event.checked })"
                        >
                          Перегляд рейтингу тренерів
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().coaches.viewProfiles"
                          (change)="patchCoaches({ viewProfiles: $event.checked })"
                        >
                          Перегляд профілів і описів
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().coaches.manage"
                          (change)="patchCoaches({ manage: $event.checked })"
                        >
                          Додавати / редагувати тренерів
                        </mat-checkbox>
                      </div>
                    }

                    @case ('competitions') {
                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().competitions.manage"
                          (change)="patchCompetitions({ manage: $event.checked })"
                        >
                          Створювати / редагувати турніри
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().competitions.manageResults"
                          (change)="patchCompetitions({ manageResults: $event.checked })"
                        >
                          Вносити / редагувати результати
                        </mat-checkbox>
                      </div>
                    }

                    @case ('applications') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість заявок</mat-label>
                          <mat-select
                            [value]="permissions().applications.scope"
                            (selectionChange)="patchApplications({ scope: asScope($event.value) })"
                          >
                            <mat-option value="own">Тільки свої заявки</mat-option>
                            <mat-option value="all">Усі заявки клубу</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>

                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().applications.submit"
                          (change)="patchApplications({ submit: $event.checked })"
                        >
                          Подавати заявки
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().applications.withdraw"
                          (change)="patchApplications({ withdraw: $event.checked })"
                        >
                          Відкликати заявки
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().applications.approve"
                          (change)="patchApplications({ approve: $event.checked })"
                        >
                          Підтверджувати / відхиляти заявки
                        </mat-checkbox>
                      </div>
                    }

                    @case ('attestations') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість кандидатів</mat-label>
                          <mat-select
                            [value]="permissions().attestations.scope"
                            (selectionChange)="patchAttestations({ scope: asScope($event.value) })"
                          >
                            <mat-option value="own">Тільки свої учні</mat-option>
                            <mat-option value="all">Усі кандидати</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>

                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().attestations.manageSessions"
                          (change)="patchAttestations({ manageSessions: $event.checked })"
                        >
                          Створювати / завершувати сесії
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().attestations.addCandidate"
                          (change)="patchAttestations({ addCandidate: $event.checked })"
                        >
                          Додавати кандидатів
                        </mat-checkbox>
                        <mat-checkbox
                          [checked]="permissions().attestations.evaluate"
                          (change)="patchAttestations({ evaluate: $event.checked })"
                        >
                          Оцінювати та присвоювати пояси
                        </mat-checkbox>
                      </div>
                    }

                    @case ('ratings') {
                      <div class="select-grid">
                        <mat-form-field appearance="outline" class="compact-field">
                          <mat-label>Видимість рейтингу</mat-label>
                          <mat-select
                            [value]="permissions().ratings.scope"
                            (selectionChange)="patchRatings({ scope: asScope($event.value) })"
                          >
                            <mat-option value="own">Тільки власні спортсмени</mat-option>
                            <mat-option value="all">Увесь клуб</mat-option>
                          </mat-select>
                        </mat-form-field>
                      </div>
                    }

                    @case ('season_best') {
                      <div class="checkbox-grid">
                        <mat-checkbox
                          [checked]="permissions().season_best.approve"
                          (change)="patchSeasonBest({ approve: $event.checked })"
                        >
                          Підтверджувати допуск до рейтингу сезону
                        </mat-checkbox>
                      </div>
                    }
                  }
                </div>
              }
            </section>
          }
        </div>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Скасувати</button>
      <button mat-flat-button type="button" [disabled]="form.invalid" (click)="save()">
        {{ data.roleModel ? 'Зберегти модель' : 'Створити модель' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .role-dialog-content {
      max-height: 72vh;
    }

    .presets-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--crm-surface-alt);
      margin-bottom: 6px;
    }

    .presets-label {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--crm-navy);
      margin-right: 4px;
    }

    .modules-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .module-card {
      border: 1px solid var(--crm-border);
      border-radius: 12px;
      padding: 12px 14px;
      background: #f8fafd;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .module-card-enabled {
      background: var(--crm-surface);
      border-color: #93b4dc;
    }

    .module-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .module-heading {
      display: flex;
      align-items: center;
      gap: 10px;
      flex: 1 1 240px;
    }

    .module-icon {
      color: var(--crm-navy);
      flex-shrink: 0;
    }

    .module-title {
      font-weight: 700;
      font-size: 0.94rem;
      color: var(--crm-navy);
    }

    .module-desc {
      font-size: 0.78rem;
      color: var(--crm-text-muted);
    }

    .module-body {
      padding-top: 10px;
      border-top: 1px solid var(--crm-border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .select-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 10px;
    }

    .compact-field {
      margin-bottom: -14px;
    }

    .checkbox-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px 18px;
    }
  `,
})
export class RoleModelDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogRef = inject(MatDialogRef<RoleModelDialogComponent, RoleModelPayload>);

  protected readonly data = inject<RoleModelDialogData>(MAT_DIALOG_DATA);
  protected readonly moduleCatalog = CRM_MODULE_CATALOG;

  protected readonly permissions = signal<RoleModulePermissions>(
    this.data.roleModel
      ? cloneRolePermissions(this.data.roleModel.permissions)
      : createCoachDefaultPermissions(),
  );

  protected readonly form = this.fb.group({
    name: [this.data.roleModel?.name ?? '', [Validators.required, Validators.minLength(2)]],
    description: [this.data.roleModel?.description ?? ''],
  });

  protected asScope(value: string): DataScope {
    return value === 'all' ? 'all' : 'own';
  }

  protected asPeriod(value: string): AttendanceEditPeriod {
    return value === 'any_month' ? 'any_month' : 'current_month';
  }

  protected isModuleEnabled(moduleId: ConfigurableModuleId): boolean {
    return this.permissions()[moduleId].enabled;
  }

  protected setModuleEnabled(moduleId: ConfigurableModuleId, enabled: boolean): void {
    this.permissions.update((current) => ({
      ...current,
      [moduleId]: { ...current[moduleId], enabled },
    }));
  }

  protected applyPreset(preset: 'coach' | 'senior' | 'full' | 'empty'): void {
    switch (preset) {
      case 'coach':
        this.permissions.set(createCoachDefaultPermissions());
        break;
      case 'senior':
        this.permissions.set(createSeniorCoachPermissions());
        break;
      case 'full':
        this.permissions.set(createFullOperationalPermissions());
        break;
      case 'empty':
        this.permissions.set(createEmptyPermissions());
        break;
    }
  }

  protected patchDashboard(patch: Partial<RoleModulePermissions['dashboard']>): void {
    this.permissions.update((c) => ({ ...c, dashboard: { ...c.dashboard, ...patch } }));
  }

  protected patchAthletes(patch: Partial<RoleModulePermissions['athletes']>): void {
    this.permissions.update((c) => ({ ...c, athletes: { ...c.athletes, ...patch } }));
  }

  protected patchGroups(patch: Partial<RoleModulePermissions['groups']>): void {
    this.permissions.update((c) => ({ ...c, groups: { ...c.groups, ...patch } }));
  }

  protected patchCoaches(patch: Partial<RoleModulePermissions['coaches']>): void {
    this.permissions.update((c) => ({ ...c, coaches: { ...c.coaches, ...patch } }));
  }

  protected patchCompetitions(patch: Partial<RoleModulePermissions['competitions']>): void {
    this.permissions.update((c) => ({ ...c, competitions: { ...c.competitions, ...patch } }));
  }

  protected patchApplications(patch: Partial<RoleModulePermissions['applications']>): void {
    this.permissions.update((c) => ({ ...c, applications: { ...c.applications, ...patch } }));
  }

  protected patchAttestations(patch: Partial<RoleModulePermissions['attestations']>): void {
    this.permissions.update((c) => ({ ...c, attestations: { ...c.attestations, ...patch } }));
  }

  protected patchRatings(patch: Partial<RoleModulePermissions['ratings']>): void {
    this.permissions.update((c) => ({ ...c, ratings: { ...c.ratings, ...patch } }));
  }

  protected patchSeasonBest(patch: Partial<RoleModulePermissions['season_best']>): void {
    this.permissions.update((c) => ({ ...c, season_best: { ...c.season_best, ...patch } }));
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    this.dialogRef.close({
      name: raw.name,
      description: raw.description,
      permissions: cloneRolePermissions(this.permissions()),
    });
  }
}

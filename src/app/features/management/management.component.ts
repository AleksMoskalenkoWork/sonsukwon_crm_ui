import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';

import {
  getEnabledModulesSummary,
  getShortEnabledModules,
  RoleModel,
  UserAccount,
} from '../../core/models/rbac.model';
import { CrmStoreService } from '../../core/services/crm-store.service';
import {
  RbacStoreService,
  RoleModelPayload,
  UserAccountPayload,
} from '../../core/services/rbac-store.service';
import {
  ConfirmDialogComponent,
  ConfirmDialogData,
} from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { RoleModelDialogComponent, RoleModelDialogData } from './role-model-dialog.component';
import { UserAccountDialogComponent, UserAccountDialogData } from './user-account-dialog.component';

@Component({
  selector: 'app-management',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTableModule,
    MatTabsModule,
    MatTooltipModule,
    PageHeaderComponent,
  ],
  template: `
    <div class="page-container">
      <app-page-header
        title="Керування доступом"
        subtitle="Моделі керування з жорстким розгалуженням ролей, правами доступу до модулів та їх функцій"
      >
        @if (selectedTabIndex() === 0) {
          <button mat-flat-button type="button" (click)="openCreateRoleModel()">
            <mat-icon aria-hidden="true">add</mat-icon>
            Нова модель керування
          </button>
        } @else {
          <button mat-flat-button type="button" (click)="openCreateUser()">
            <mat-icon aria-hidden="true">person_add</mat-icon>
            Новий користувач
          </button>
        }
      </app-page-header>

      <div class="role-notice">
        <mat-icon aria-hidden="true">admin_panel_settings</mat-icon>
        <span>
          Лише Головний адмін має доступ до цього модуля та повні права у системі. Будь-які зміни у
          моделі керування одразу застосовуються до всіх призначених користувачів.
        </span>
      </div>

      <mat-tab-group
        class="surface-card"
        animationDuration="150ms"
        [selectedIndex]="selectedTabIndex()"
        (selectedIndexChange)="selectedTabIndex.set($event)"
      >
        <mat-tab label="Моделі керування">
          <div class="tab-content">
            <div class="models-grid">
              <mat-card class="model-card model-card-admin" appearance="outlined">
                <mat-card-header>
                  <mat-icon mat-card-avatar class="admin-avatar" aria-hidden="true"
                    >shield</mat-icon
                  >
                  <mat-card-title>Головний адмін</mat-card-title>
                  <mat-card-subtitle>Системна · Повний доступ</mat-card-subtitle>
                </mat-card-header>
                <mat-card-content class="model-body">
                  <div class="badges-row">
                    <span class="status-badge status-active">Незмінна системна роль</span>
                    <span class="status-badge status-info">
                      Користувачів: {{ headAdminCount() }}
                    </span>
                  </div>
                  <p class="model-desc">
                    Має необмежені права до всіх модулів, включно з модулем «Керування»,
                    налаштуванням ролей, зміною поясів, атестацією, групами та звітами за будь-який
                    період.
                  </p>
                  <mat-chip-set aria-label="Доступні модулі Головного адміна">
                    <mat-chip>Усі 10 модулів · повні права</mat-chip>
                    <mat-chip>Керування доступами</mat-chip>
                  </mat-chip-set>
                </mat-card-content>
              </mat-card>

              @for (model of rbacStore.roleModels(); track model.id) {
                <mat-card class="model-card" appearance="outlined">
                  <mat-card-header>
                    <mat-icon mat-card-avatar class="role-avatar" aria-hidden="true">tune</mat-icon>
                    <mat-card-title>{{ model.name }}</mat-card-title>
                    <mat-card-subtitle>
                      {{ model.systemDefault ? 'Стандартна модель' : 'Користувацька модель' }}
                    </mat-card-subtitle>
                  </mat-card-header>
                  <mat-card-content class="model-body">
                    <div class="badges-row">
                      <span class="status-badge status-info">
                        Користувачів: {{ assignedCount(model.id) }}
                      </span>
                      <span
                        class="status-badge"
                        [class.status-active]="enabledSummary(model).length > 0"
                        [class.status-inactive]="enabledSummary(model).length === 0"
                      >
                        Модулів: {{ enabledSummary(model).length }} / 9
                      </span>
                    </div>

                    @if (model.description) {
                      <p class="model-desc">{{ model.description }}</p>
                    }

                    <div class="permissions-summary">
                      <span class="cell-secondary">Увімкнені модулі та обмеження:</span>
                      @if (enabledSummary(model).length === 0) {
                        <span class="cell-secondary">Жодного модуля не ввімкнено.</span>
                      } @else {
                        <mat-chip-set [attr.aria-label]="'Права моделі ' + model.name">
                          @for (chip of enabledSummary(model); track chip) {
                            <mat-chip>{{ chip }}</mat-chip>
                          }
                        </mat-chip-set>
                      }
                    </div>
                  </mat-card-content>
                  <mat-card-actions class="card-actions">
                    <button mat-flat-button type="button" (click)="openEditRoleModel(model)">
                      <mat-icon aria-hidden="true">tune</mat-icon>
                      Налаштувати права
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      (click)="duplicateModel(model)"
                      matTooltip="Дублювати модель"
                      [attr.aria-label]="'Дублювати модель ' + model.name"
                    >
                      <mat-icon aria-hidden="true">content_copy</mat-icon>
                    </button>
                    <button
                      mat-icon-button
                      type="button"
                      [disabled]="Boolean(model.systemDefault) || assignedCount(model.id) > 0"
                      (click)="deleteModel(model)"
                      [matTooltip]="deleteDisabledReason(model)"
                      [attr.aria-label]="'Видалити модель ' + model.name"
                    >
                      <mat-icon aria-hidden="true">delete_outline</mat-icon>
                    </button>
                  </mat-card-actions>
                </mat-card>
              }
            </div>
          </div>
        </mat-tab>

        <mat-tab [label]="'Користувачі та ролі (' + rbacStore.userAccounts().length + ')'">
          <div class="tab-content">
            @if (rbacStore.userAccounts().length === 0) {
              <div class="empty-state">
                <mat-icon aria-hidden="true">manage_accounts</mat-icon>
                <span>Облікових записів ще не додано.</span>
                <button mat-flat-button type="button" (click)="openCreateUser()">
                  <mat-icon aria-hidden="true">person_add</mat-icon>
                  Новий користувач
                </button>
              </div>
            } @else {
              <div class="table-wrapper">
                <table
                  mat-table
                  [dataSource]="rbacStore.userAccounts()"
                  class="data-table"
                  aria-label="Користувачі та призначені моделі керування"
                >
                  <ng-container matColumnDef="user">
                    <th mat-header-cell *matHeaderCellDef>Користувач</th>
                    <td mat-cell *matCellDef="let acc">
                      <div class="cell-primary">{{ acc.name }}</div>
                      <div class="cell-secondary">{{ acc.email }}</div>
                      @if (acc.coachId) {
                        <div class="cell-secondary">Тренер: {{ coachName(acc.coachId) }}</div>
                      }
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="roleModel">
                    <th mat-header-cell *matHeaderCellDef>Модель керування</th>
                    <td mat-cell *matCellDef="let acc">
                      @if (acc.isHeadAdmin) {
                        <span class="status-badge status-active">
                          <mat-icon class="badge-icon" aria-hidden="true">shield</mat-icon>
                          Головний адмін (усе)
                        </span>
                      } @else {
                        <mat-form-field appearance="outline" class="inline-role-select">
                          <mat-label>Роль</mat-label>
                          <mat-select
                            [value]="acc.roleModelId"
                            (selectionChange)="assignRoleModel(acc, $event.value)"
                            [attr.aria-label]="'Модель керування для ' + acc.name"
                          >
                            @for (model of rbacStore.roleModels(); track model.id) {
                              <mat-option [value]="model.id">{{ model.name }}</mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      }
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="modules">
                    <th mat-header-cell *matHeaderCellDef>Доступні модулі</th>
                    <td mat-cell *matCellDef="let acc">
                      @if (acc.isHeadAdmin) {
                        <span class="cell-primary">Усі модулі та «Керування»</span>
                      } @else {
                        <div class="module-tags">
                          @for (label of userModuleLabels(acc); track label) {
                            <span class="status-badge status-upcoming">{{ label }}</span>
                          } @empty {
                            <span class="status-badge status-inactive">Немає доступів</span>
                          }
                        </div>
                      }
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="active">
                    <th mat-header-cell *matHeaderCellDef>Статус</th>
                    <td mat-cell *matCellDef="let acc">
                      @if (acc.isHeadAdmin) {
                        <span class="status-badge status-active">Активний</span>
                      } @else {
                        <mat-slide-toggle
                          [checked]="acc.active"
                          (change)="toggleActive(acc)"
                          [aria-label]="'Статус доступу для ' + acc.name"
                        >
                          {{ acc.active ? 'Активний' : 'Вимкнено' }}
                        </mat-slide-toggle>
                      }
                    </td>
                  </ng-container>

                  <ng-container matColumnDef="actions">
                    <th mat-header-cell *matHeaderCellDef>Дії</th>
                    <td mat-cell *matCellDef="let acc">
                      @if (!acc.isHeadAdmin) {
                        <div class="actions-cell">
                          <button
                            mat-icon-button
                            type="button"
                            (click)="openEditUser(acc)"
                            matTooltip="Редагувати користувача"
                            [attr.aria-label]="'Редагувати користувача ' + acc.name"
                          >
                            <mat-icon aria-hidden="true">edit</mat-icon>
                          </button>
                          <button
                            mat-icon-button
                            type="button"
                            (click)="deleteUser(acc)"
                            matTooltip="Видалити користувача"
                            [attr.aria-label]="'Видалити користувача ' + acc.name"
                          >
                            <mat-icon aria-hidden="true">delete_outline</mat-icon>
                          </button>
                        </div>
                      } @else {
                        <span class="cell-secondary">Захищено</span>
                      }
                    </td>
                  </ng-container>

                  <tr mat-header-row *matHeaderRowDef="userColumns"></tr>
                  <tr mat-row *matRowDef="let row; columns: userColumns"></tr>
                </table>
              </div>
            }
          </div>
        </mat-tab>
      </mat-tab-group>
    </div>
  `,
  styles: `
    .tab-content {
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .models-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
    }

    .model-card {
      border-radius: 12px;
      display: flex;
      flex-direction: column;
    }

    .model-card-admin {
      border-color: #86efac;
      background: linear-gradient(180deg, #f0fdf4 0%, #ffffff 100%);
    }

    .admin-avatar {
      background: #146c35;
      color: #ffffff;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .role-avatar {
      background: var(--crm-navy);
      color: #ffffff;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .model-body {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 10px;
      flex: 1 1 auto;
    }

    .badges-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .model-desc {
      margin: 0;
      font-size: 0.87rem;
      line-height: 1.45;
      color: var(--crm-text);
    }

    .permissions-summary {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding-top: 6px;
      border-top: 1px solid var(--crm-border);
    }

    .card-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      padding: 8px 12px 12px;
    }

    .inline-role-select {
      min-width: 210px;
      margin-top: 10px;
      margin-bottom: -10px;
    }

    .module-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .badge-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }
  `,
})
export class ManagementComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly store = inject(CrmStoreService);
  protected readonly rbacStore = inject(RbacStoreService);
  protected readonly Boolean = Boolean;

  protected readonly selectedTabIndex = signal(0);
  protected readonly userColumns: readonly string[] = [
    'user',
    'roleModel',
    'modules',
    'active',
    'actions',
  ];

  protected readonly headAdminCount = computed(
    () => this.rbacStore.userAccounts().filter((acc) => acc.isHeadAdmin).length,
  );

  protected assignedCount(roleModelId: string): number {
    return this.rbacStore.getAssignedUsersCount(roleModelId);
  }

  protected enabledSummary(model: RoleModel): readonly string[] {
    return getEnabledModulesSummary(model.permissions);
  }

  protected userModuleLabels(account: UserAccount): readonly string[] {
    const model = this.rbacStore.getRoleModelById(account.roleModelId);
    return model ? getShortEnabledModules(model.permissions) : [];
  }

  protected coachName(coachId: string): string {
    return this.store.getCoachById(coachId)?.fullName ?? 'Невідомо';
  }

  protected deleteDisabledReason(model: RoleModel): string {
    if (model.systemDefault) {
      return 'Стандартну модель не можна видалити';
    }
    if (this.assignedCount(model.id) > 0) {
      return 'Модель призначено користувачам — спочатку переведіть їх на іншу модель';
    }
    return 'Видалити модель';
  }

  protected openCreateRoleModel(): void {
    const ref = this.dialog.open<RoleModelDialogComponent, RoleModelDialogData, RoleModelPayload>(
      RoleModelDialogComponent,
      {
        data: { roleModel: null },
        width: '820px',
        maxWidth: '95vw',
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleCreateRoleModel(payload);
      });
  }

  protected openEditRoleModel(roleModel: RoleModel): void {
    const ref = this.dialog.open<RoleModelDialogComponent, RoleModelDialogData, RoleModelPayload>(
      RoleModelDialogComponent,
      {
        data: { roleModel },
        width: '820px',
        maxWidth: '95vw',
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateRoleModel(roleModel.id, payload);
      });
  }

  protected duplicateModel(model: RoleModel): void {
    void this.handleDuplicateModel(model);
  }

  protected deleteModel(model: RoleModel): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити модель керування?',
          message: `Модель «${model.name}» буде видалено без можливості відновлення.`,
          confirmLabel: 'Видалити',
          destructive: true,
        },
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        void this.handleDeleteModel(model);
      });
  }

  protected openCreateUser(): void {
    const ref = this.dialog.open<
      UserAccountDialogComponent,
      UserAccountDialogData,
      UserAccountPayload
    >(UserAccountDialogComponent, {
      data: { account: null },
      maxWidth: '560px',
      width: '95vw',
    });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleCreateUser(payload);
      });
  }

  protected openEditUser(account: UserAccount): void {
    const ref = this.dialog.open<
      UserAccountDialogComponent,
      UserAccountDialogData,
      UserAccountPayload
    >(UserAccountDialogComponent, {
      data: { account },
      maxWidth: '560px',
      width: '95vw',
    });
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((payload) => {
        if (!payload) {
          return;
        }
        void this.handleUpdateUser(account.id, payload);
      });
  }

  protected assignRoleModel(account: UserAccount, roleModelId: string): void {
    void this.handleAssignRoleModel(account, roleModelId);
  }

  protected toggleActive(account: UserAccount): void {
    void this.handleToggleActive(account);
  }

  protected deleteUser(account: UserAccount): void {
    const ref = this.dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(
      ConfirmDialogComponent,
      {
        data: {
          title: 'Видалити користувача?',
          message: `Обліковий запис «${account.name}» (${account.email}) буде видалено.`,
          confirmLabel: 'Видалити',
          destructive: true,
        },
      },
    );
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        void this.handleDeleteUser(account);
      });
  }

  private async handleCreateRoleModel(payload: RoleModelPayload): Promise<void> {
    const res = await this.store.addRoleModel(payload);
    this.snackBar.open(res.ok ? 'Модель керування створено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateRoleModel(
    roleModelId: string,
    payload: RoleModelPayload,
  ): Promise<void> {
    const res = await this.store.updateRoleModel(roleModelId, payload);
    this.snackBar.open(
      res.ok ? 'Права моделі керування оновлено.' : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 3000 },
    );
  }

  private async handleDuplicateModel(model: RoleModel): Promise<void> {
    const res = await this.store.duplicateRoleModel(model.id);
    this.snackBar.open(
      res.ok ? `Створено копію моделі «${model.name}».` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 2800 },
    );
  }

  private async handleDeleteModel(model: RoleModel): Promise<void> {
    const res = await this.store.deleteRoleModel(model.id);
    this.snackBar.open(
      res.ok ? `Модель «${model.name}» видалено.` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 3000 },
    );
  }

  private async handleCreateUser(payload: UserAccountPayload): Promise<void> {
    const res = await this.store.addUserAccount(payload);
    this.snackBar.open(res.ok ? 'Користувача створено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleUpdateUser(accountId: string, payload: UserAccountPayload): Promise<void> {
    const res = await this.store.updateUserAccount(accountId, payload);
    this.snackBar.open(res.ok ? 'Дані користувача оновлено.' : (res.error ?? 'Помилка.'), 'OK', {
      duration: 3000,
    });
  }

  private async handleAssignRoleModel(account: UserAccount, roleModelId: string): Promise<void> {
    const res = await this.store.assignUserRoleModel(account.id, roleModelId);
    const modelName = this.rbacStore.getRoleModelById(roleModelId)?.name ?? '';
    this.snackBar.open(
      res.ok ? `Для ${account.name} призначено модель «${modelName}».` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 3000 },
    );
  }

  private async handleToggleActive(account: UserAccount): Promise<void> {
    const wasActive = account.active;
    const res = await this.store.toggleUserAccountActive(account.id);
    const msg = wasActive
      ? `Доступ для ${account.name} вимкнено.`
      : `Доступ для ${account.name} активовано.`;
    this.snackBar.open(res.ok ? msg : (res.error ?? 'Помилка.'), 'OK', { duration: 2800 });
  }

  private async handleDeleteUser(account: UserAccount): Promise<void> {
    const res = await this.store.deleteUserAccount(account.id);
    this.snackBar.open(
      res.ok ? `Користувача ${account.name} видалено.` : (res.error ?? 'Помилка.'),
      'OK',
      { duration: 3000 },
    );
  }
}

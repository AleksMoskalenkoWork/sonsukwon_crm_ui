import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';

import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-no-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatButtonModule, MatIconModule],
  template: `
    <div class="page-container no-access-wrap">
      <mat-card class="no-access-card" appearance="outlined">
        <div class="icon-circle" aria-hidden="true">
          <mat-icon>block</mat-icon>
        </div>
        <h1>Немає доступних модулів</h1>
        <p class="description">
          Для вашої моделі керування
          @if (auth.currentUser(); as user) {
            (<strong>{{ user.roleModelName }}</strong
            >)
          }
          наразі не ввімкнено жодного модуля. Зверніться до Головного адміна для надання доступу.
        </p>
        <button mat-flat-button type="button" (click)="logout()">
          <mat-icon aria-hidden="true">logout</mat-icon>
          Вийти із системи
        </button>
      </mat-card>
    </div>
  `,
  styles: `
    .no-access-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: calc(100vh - 120px);
    }

    .no-access-card {
      max-width: 480px;
      width: 100%;
      padding: 36px 28px;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      border-radius: 16px;
    }

    .icon-circle {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background: var(--crm-danger-bg);
      color: var(--crm-danger-fg);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-circle mat-icon {
      font-size: 32px;
      width: 32px;
      height: 32px;
    }

    h1 {
      margin: 0;
      font-size: 1.4rem;
      color: var(--crm-navy);
    }

    .description {
      margin: 0;
      color: var(--crm-text-muted);
      line-height: 1.55;
      font-size: 0.94rem;
    }
  `,
})
export class NoAccessComponent {
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);

  protected logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}

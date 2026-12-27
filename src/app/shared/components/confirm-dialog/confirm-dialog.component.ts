import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

export interface ConfirmDialogData {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly destructive?: boolean;
}

@Component({
  selector: 'app-confirm-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title class="confirm-title">
      @if (data.destructive) {
        <mat-icon class="confirm-icon" aria-hidden="true">warning_amber</mat-icon>
      }
      <span>{{ data.title }}</span>
    </h2>
    <mat-dialog-content>
      <p class="confirm-message">{{ data.message }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">
        {{ data.cancelLabel ?? 'Скасувати' }}
      </button>
      <button
        mat-flat-button
        type="button"
        [class.confirm-destructive]="data.destructive"
        [mat-dialog-close]="true"
      >
        {{ data.confirmLabel ?? 'Підтвердити' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .confirm-title {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .confirm-icon {
      color: var(--crm-danger-fg);
    }

    .confirm-message {
      margin: 0;
      font-size: 0.94rem;
      line-height: 1.5;
      color: var(--crm-text);
      max-width: 440px;
    }

    .confirm-destructive {
      --mat-button-filled-container-color: var(--crm-danger-fg);
      --mat-button-filled-label-text-color: #ffffff;
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  protected readonly dialogRef = inject(MatDialogRef<ConfirmDialogComponent, boolean>);
}

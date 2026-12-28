import { expect, Locator, Page } from '@playwright/test';

export class ConfirmDialogPage {
  readonly dialog: Locator;

  constructor(page: Page) {
    this.dialog = page.getByRole('dialog');
  }

  async expectTitle(title: string | RegExp): Promise<void> {
    await expect(this.dialog.getByRole('heading', { name: title })).toBeVisible();
  }

  async confirm(label = 'Видалити'): Promise<void> {
    await this.dialog.getByRole('button', { name: label }).click();
  }

  async cancel(label = 'Скасувати'): Promise<void> {
    await this.dialog.getByRole('button', { name: label }).click();
  }
}

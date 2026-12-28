import { Locator, Page } from '@playwright/test';

export interface CoachFormInput {
  readonly fullName: string;
  readonly beltLabel?: RegExp;
  readonly experienceYears?: string;
  readonly specialization?: string;
  readonly gymLocation?: string;
  readonly phone?: string;
}

export class CoachesPage {
  readonly heading: Locator;
  readonly searchInput: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Тренери клубу' });
    this.searchInput = page.getByLabel('Пошук тренера');
  }

  row(name: string | RegExp): Locator {
    return this.page.getByRole('row', { name });
  }

  async openCreate(): Promise<void> {
    await this.page.getByRole('button', { name: 'Додати тренера' }).first().click();
  }

  async fillAndSave(data: CoachFormInput): Promise<void> {
    const dialog = this.page.getByRole('dialog');
    await dialog.getByLabel('ПІБ тренера').fill(data.fullName);
    if (data.beltLabel) {
      await dialog.getByLabel('Пояс (Дан / Куп)').click();
      await this.page.getByRole('option', { name: data.beltLabel }).click();
    }
    if (data.experienceYears !== undefined) {
      await dialog.getByLabel('Стаж (років)').fill(data.experienceYears);
    }
    if (data.specialization !== undefined) {
      await dialog.getByLabel('Спеціалізація').fill(data.specialization);
    }
    if (data.gymLocation !== undefined) {
      await dialog.getByLabel('Зал / філія').fill(data.gymLocation);
    }
    if (data.phone !== undefined) {
      await dialog.getByLabel('Телефон').fill(data.phone);
    }
    await dialog.getByRole('button', { name: 'Зберегти' }).click();
  }

  async search(term: string): Promise<void> {
    await this.searchInput.fill(term);
  }

  async clearSearch(): Promise<void> {
    await this.page.getByRole('button', { name: 'Очистити пошук' }).click();
  }

  async resetFilters(): Promise<void> {
    await this.page.getByRole('button', { name: 'Скинути фільтри' }).first().click();
  }

  async retryLoad(): Promise<void> {
    await this.page.getByRole('button', { name: 'Спробувати ще раз' }).click();
  }
}

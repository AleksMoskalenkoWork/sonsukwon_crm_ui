import { Locator, Page } from '@playwright/test';

export class AthletesPage {
  readonly heading: Locator;
  readonly searchInput: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'База спортсменів' });
    this.searchInput = page.getByLabel('Пошук за ПІБ або приміткою');
  }

  row(name: string | RegExp): Locator {
    return this.page.getByRole('row', { name });
  }

  async openCreate(): Promise<void> {
    await this.page.getByRole('button', { name: 'Додати спортсмена' }).first().click();
  }

  async resetFilters(): Promise<void> {
    await this.page.getByRole('button', { name: 'Скинути фільтри' }).first().click();
  }
}

import { Locator, Page } from '@playwright/test';

export class ShellPage {
  readonly navigation: Locator;
  readonly profileRegion: Locator;
  readonly userMenuButton: Locator;
  readonly menuToggleButton: Locator;

  constructor(private readonly page: Page) {
    this.navigation = page.getByRole('navigation', { name: 'Головна навігація' });
    this.profileRegion = page.getByRole('region', { name: 'Поточний користувач' });
    this.userMenuButton = page.getByRole('button', { name: /меню користувача/ });
    this.menuToggleButton = page.getByRole('button', { name: 'Відкрити або закрити меню' });
  }

  async navigateTo(linkName: string | RegExp): Promise<void> {
    await this.navigation.getByRole('link', { name: linkName }).click();
  }

  async openUserMenu(): Promise<void> {
    await this.userMenuButton.click();
  }

  async openProfileFromMenu(): Promise<void> {
    await this.openUserMenu();
    await this.page.getByRole('menuitem', { name: 'Редагувати профіль' }).click();
  }

  async openProfileFromSidenav(): Promise<void> {
    await this.profileRegion.getByRole('button', { name: 'Редагувати профіль' }).click();
  }

  async logout(): Promise<void> {
    await this.openUserMenu();
    await this.page.getByRole('menuitem', { name: 'Вийти' }).click();
  }

  async toggleSidenav(): Promise<void> {
    await this.menuToggleButton.click();
  }
}

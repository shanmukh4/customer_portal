import { Injectable } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly storageKey = 'customerPortalTheme';
  private currentMode: ThemeMode = 'light';

  get isDarkMode(): boolean {
    return this.currentMode === 'dark';
  }

  initTheme(): void {
    const savedTheme = localStorage.getItem(this.storageKey) as ThemeMode | null;
    this.currentMode = savedTheme || 'light';
    this.applyThemeClass();
  }

  toggleTheme(): void {
    this.currentMode = this.isDarkMode ? 'light' : 'dark';
    localStorage.setItem(this.storageKey, this.currentMode);
    this.applyThemeClass();
  }

  private applyThemeClass(): void {
    document.body.classList.toggle('dark-mode', this.isDarkMode);
  }
}

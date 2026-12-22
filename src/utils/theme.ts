export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'wayfare-split:theme-v1';

export function normalizeThemePreference(raw: unknown): ThemePreference {
  if (raw === 'dark' || raw === 'light' || raw === 'system') {
    return raw;
  }
  return 'light';
}

export function resolveIsDark(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): boolean {
  if (preference === 'dark') return true;
  if (preference === 'light') return false;
  return systemPrefersDark;
}

export function toggleThemePreference(
  current: ThemePreference,
  systemPrefersDark: boolean,
): ThemePreference {
  const currentlyDark = resolveIsDark(current, systemPrefersDark);
  return currentlyDark ? 'light' : 'dark';
}

export function loadThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'light';
  try {
    return normalizeThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function saveThemePreference(preference: ThemePreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function applyThemeClass(isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#0f172a' : '#1d4ed8');
  }
}

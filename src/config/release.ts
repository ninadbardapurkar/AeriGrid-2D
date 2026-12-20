export const APP_VERSION = '1.0.0';
export const RELEASE_CHANNEL = 'STAGE-1-ENGINE';

export interface DesktopReleaseUrls {
  releasesPageUrl: string;
  latestWindowsInstallerHint: string;
}

export function getDesktopReleaseUrls(repoSlug: string): DesktopReleaseUrls {
  const cleanedSlug = repoSlug.trim().replace(/^\/+|\/+$/g, '');
  const baseUrl = `https://github.com/${cleanedSlug}`;
  return {
    releasesPageUrl: `${baseUrl}/releases`,
    latestWindowsInstallerHint: `${baseUrl}/releases/latest/download/AeroGrid-2D_${APP_VERSION}_x64-setup.exe`,
  };
}

export function isDesktopRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & { __TAURI_INTERNALS__?: unknown };
  if (Boolean(win.__TAURI_INTERNALS__)) {
    return true;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav?.standalone === true) {
    return true;
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(display-mode: standalone)').matches;
  }
  return false;
}

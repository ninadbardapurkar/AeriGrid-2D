import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  getDesktopReleaseUrls,
  isDesktopRuntime,
  RELEASE_CHANNEL,
} from './release';

describe('release config', () => {
  it('getDesktopReleaseUrls builds valid HTTPS GitHub Releases links and strips leading/trailing slashes', () => {
    const urls = getDesktopReleaseUrls('/aerogrid/aerogrid-2d/');
    expect(urls.releasesPageUrl).toBe(
      'https://github.com/aerogrid/aerogrid-2d/releases'
    );
    expect(urls.latestWindowsInstallerHint).toBe(
      `https://github.com/aerogrid/aerogrid-2d/releases/latest/download/AeroGrid-2D_${APP_VERSION}_x64-setup.exe`
    );
    expect(() => new URL(urls.releasesPageUrl)).not.toThrow();
    expect(() => new URL(urls.latestWindowsInstallerHint)).not.toThrow();
  });

  it('APP_VERSION matches strict semver and isDesktopRuntime() returns false in test environment', () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(RELEASE_CHANNEL).toBe('STAGE-1-ENGINE');
    expect(isDesktopRuntime()).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { getSafePortalLinks, PORTAL_CONFIG } from './portal';

describe('portal config', () => {
  it('getSafePortalLinks preserves valid https:// URLs and strips javascript: or malformed URLs', () => {
    const valid = getSafePortalLinks(PORTAL_CONFIG);
    expect(valid.githubUrl).toBe('https://github.com/aerogrid-2d/aerogrid-2d');
    expect(valid.youtubeUrl).toBe('https://www.youtube.com/');
    expect(valid.dmUrl).toBe('https://wa.me/');
    expect(valid.callUrl).toBe('https://cal.com/');

    const unsafe = getSafePortalLinks({
      githubRepoSlug: '',
      youtubeUrl: 'javascript:alert(1)',
      dmUrl: 'not a url',
      callUrl: 'https://cal.com/aerogrid',
      proPriceInr: 99,
    });
    expect(unsafe.githubUrl).toBeNull();
    expect(unsafe.youtubeUrl).toBeNull();
    expect(unsafe.dmUrl).toBeNull();
    expect(unsafe.callUrl).toBe('https://cal.com/aerogrid');
  });
});

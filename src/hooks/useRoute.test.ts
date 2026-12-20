import { describe, expect, it } from 'vitest';
import { normalizeRoute } from './useRoute';

describe('useRoute normalizeRoute', () => {
  it('maps /studio, /login, and unknown paths correctly', () => {
    expect(normalizeRoute('/studio')).toBe('/studio');
    expect(normalizeRoute('/studio/abc')).toBe('/studio');
    expect(normalizeRoute('/studio/')).toBe('/studio');
    expect(normalizeRoute('/login')).toBe('/login');
    expect(normalizeRoute('/login/callback')).toBe('/login');
    expect(normalizeRoute('/')).toBe('/');
    expect(normalizeRoute('/unknown')).toBe('/');
    expect(normalizeRoute('/dashboard')).toBe('/');
  });
});

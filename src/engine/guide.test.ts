import { describe, expect, it } from 'vitest';
import { GUIDE_STEPS } from './guide';

describe('guide engine', () => {
  it('GUIDE_STEPS has 5 sequential entries (01..05) with positive durationMs and non-empty titles/tips', () => {
    expect(GUIDE_STEPS).toHaveLength(5);
    GUIDE_STEPS.forEach((step, idx) => {
      expect(step.indexLabel).toBe(String(idx + 1).padStart(2, '0'));
      expect(step.durationMs).toBeGreaterThan(0);
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.summary.trim().length).toBeGreaterThan(0);
      expect(step.cadTip.trim().length).toBeGreaterThan(0);
    });
  });
});

import { describe, expect, it } from 'vitest';

import {
  BELT_DEFINITIONS,
  getBeltDefinition,
  getBeltDisplayText,
  getNextBeltRank,
  isBeltRank,
} from './belt.model';

describe('belt.model', () => {
  it('validates all defined belt ranks and rejects invalid values', () => {
    for (const belt of BELT_DEFINITIONS) {
      expect(isBeltRank(belt.rank)).toBe(true);
    }
    expect(isBeltRank('11_gup')).toBe(false);
    expect(isBeltRank('7_dan')).toBe(false);
    expect(isBeltRank('')).toBe(false);
    expect(isBeltRank(10)).toBe(false);
    expect(isBeltRank(null)).toBe(false);
    expect(isBeltRank(undefined)).toBe(false);
    expect(isBeltRank({})).toBe(false);
  });

  it('returns exact belt definition and display text', () => {
    const def = getBeltDefinition('4_dan');
    expect(def.label).toBe('4 Дан');
    expect(def.isDan).toBe(true);
    expect(def.danStripes).toBe(4);
    expect(getBeltDisplayText('10_gup')).toBe('10 куп · Білий');
    expect(getBeltDisplayText('1_dan')).toBe('1 Дан · Чорний');
  });

  it('computes next belt rank including gup-to-dan transition and top rank null', () => {
    expect(getNextBeltRank('10_gup')).toBe('9_gup');
    expect(getNextBeltRank('1_gup')).toBe('1_dan');
    expect(getNextBeltRank('5_dan')).toBe('6_dan');
    expect(getNextBeltRank('6_dan')).toBeNull();
  });
});

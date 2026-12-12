import { describe, expect, it } from 'vitest';
import { formatMoney } from './money';

describe('formatMoney', () => {
  it('formats numbers and numeric strings as BDT', () => {
    expect(formatMoney(250)).toContain('250');
    expect(formatMoney('250.50')).toContain('250.5');
  });

  it('returns a dash for non-numeric input', () => {
    expect(formatMoney('abc')).toBe('—');
  });
});

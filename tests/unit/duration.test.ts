import { parseDurationToSeconds } from '../../src/utils/duration';

describe('parseDurationToSeconds', () => {
  test.each([
    ['30s', 30],
    ['15m', 900],
    ['12h', 43200],
    ['7d', 604800],
    ['1d12h', 129600],
    ['90', 90],
    ['2.5h', 9000],
  ])('parses "%s" into %i seconds', (input, expected) => {
    expect(parseDurationToSeconds(input)).toBe(expected);
  });

  test('throws on invalid input', () => {
    expect(() => parseDurationToSeconds('abc')).toThrow(/Invalid duration/);
    expect(() => parseDurationToSeconds('')).toThrow(/Invalid duration/);
    expect(() => parseDurationToSeconds('10x')).toThrow(/Invalid duration/);
  });
});

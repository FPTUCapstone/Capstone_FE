import { describe, expect, it } from 'vitest';

import { completeTime, formatTimeTyping } from '../utils/timeInput';

describe('formatTimeTyping', () => {
  it.each([
    ['', ''],
    ['0', '0'],
    ['08', '08'],
    ['080', '08:0'],
    ['0800', '08:00'],
    ['2359', '23:59'],
    ['130', '13:0'],
    ['08:00', '08:00'],
    ['08:', '08:'],
    ['25:00', '25:00'],
    ['25', '25'],
  ])('turns %j into %j', (raw, expected) => {
    expect(formatTimeTyping(raw)).toBe(expected);
  });

  it.each(['830', '8300', '250', '2500', '240'])(
    'does not guess a colon when the first two digits are not an hour: %j',
    (raw) => {
      expect(formatTimeTyping(raw)).toBe(raw);
    },
  );

  it('keeps 830 as typed digit by digit so that leaving the field can complete it', () => {
    expect(['8', '83', '830'].map(formatTimeTyping)).toEqual(['8', '83', '830']);
  });

  it('drops letters and cuts to five characters', () => {
    expect(formatTimeTyping('08a:00')).toBe('08:00');
    expect(formatTimeTyping('08:0012')).toBe('08:00');
    expect(formatTimeTyping('080012')).toBe('08:00');
  });
});

describe('completeTime', () => {
  it.each([
    ['8', '08:00'],
    ['08', '08:00'],
    ['830', '08:30'],
    ['0830', '08:30'],
    ['8:30', '08:30'],
    ['08:30', '08:30'],
    ['22', '22:00'],
  ])('completes %j to %j', (raw, expected) => {
    expect(completeTime(raw)).toBe(expected);
  });

  it.each(['', '8:3', '25', '2560', '24:00', '08:60', 'abc'])('leaves %j as typed', (raw) => {
    expect(completeTime(raw)).toBe(raw);
  });
});

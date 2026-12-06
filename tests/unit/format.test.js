import { describe, it, expect } from 'vitest';
import {
  round2, money, ghs, compact, signed, parseAmount, groupLabel, relTime, timeLabel,
  initials, firstName, shortName, handleFrom, normalizeGhPhone, isEmail, txRef, greeting, DAY
} from '../../src/lib/format.js';
import { NOW } from './helpers.js';

describe('round2', () => {
  it('fixes binary float drift to the pesewa', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(4819.700000000001)).toBe(4819.7);
    expect(round2(1.005)).toBe(1.01);
  });
});

describe('money formatting', () => {
  it('groups thousands and fixes decimals', () => {
    expect(money(4820)).toBe('4,820.00');
    expect(money(4820, 0)).toBe('4,820');
    expect(ghs(-85)).toBe('GHS 85.00');
    expect(signed(200)).toBe('+GHS 200.00');
    expect(signed(-85.5)).toBe('-GHS 85.50');
  });
  it('compacts large amounts', () => {
    expect(compact(950)).toBe('GHS 950');
    expect(compact(1200)).toBe('GHS 1.2K');
    expect(compact(1000)).toBe('GHS 1K');
    expect(compact(12000)).toBe('GHS 12K');
  });
});

describe('parseAmount', () => {
  it.each([
    ['50', 50], ['1,250', 1250], ['GHS 50', 50], ['50.5', 50.5], ['0.25', 0.25], [' 12.30 ', 12.3], ['.5', 0.5], [75, 75]
  ])('parses %s', (input, out) => expect(parseAmount(input)).toBe(out));

  it.each([['', ''], ['abc', 'abc'], ['1.234', 'three decimals'], ['-5', 'negative'], ['5e3', 'exponent'], ['1.2.3', 'two points']])(
    'rejects %s (%s)', input => expect(parseAmount(input)).toBeNaN()
  );
});

describe('dates', () => {
  it('labels groups relative to now', () => {
    expect(groupLabel(NOW - 60_000, NOW)).toBe('Today');
    expect(groupLabel(NOW - DAY, NOW)).toBe('Yesterday');
    expect(groupLabel(NOW - 5 * DAY, NOW)).toBe('1 Dec');
    expect(groupLabel(NOW - 400 * DAY, NOW)).toBe('1 Nov 2025');
  });
  it('gives relative times for contacts', () => {
    expect(relTime(NOW - 10_000, NOW)).toBe('Just now');
    expect(relTime(NOW - 5 * 60_000, NOW)).toBe('5m ago');
    expect(relTime(NOW - 3 * 3600_000, NOW)).toBe('3h ago');
    expect(relTime(NOW - DAY, NOW)).toBe('Yesterday');
  });
  it('formats times and greetings', () => {
    expect(timeLabel(NOW)).toBe('9:41');
    expect(greeting(NOW)).toBe('Good morning');
    expect(greeting(NOW + 5 * 3600_000)).toBe('Good afternoon');
    expect(greeting(NOW + 10 * 3600_000)).toBe('Good evening');
  });
  it('builds a stable transaction reference', () => {
    expect(txRef({ id: 's02', ts: NOW })).toBe('FNL-20261206-0S02');
    expect(txRef({ id: 't-abc123', ts: NOW })).toBe('FNL-20261206-C123');
  });
});

describe('names', () => {
  it('derives display forms from a full name', () => {
    expect(initials('Kwame Asante')).toBe('KA');
    expect(initials('  ama  ')).toBe('A');
    expect(initials('Efua Akosua Agyemang')).toBe('EA');
    expect(firstName('Kwame Asante')).toBe('Kwame');
    expect(shortName('Kwame Asante')).toBe('Kwame A.');
    expect(handleFrom('Kwame Asante')).toBe('@kwame.a');
    expect(handleFrom('Ẹ̀fúà Mensah-Bonsu')).toBe('@efua.m');
  });
});

describe('Ghana phone numbers', () => {
  it.each([
    ['024 000 0000', '+233 24 000 0000'],
    ['0240000000', '+233 24 000 0000'],
    ['+233240000000', '+233 24 000 0000'],
    ['233 20 123 4567', '+233 20 123 4567'],
    ['055-123-4567', '+233 55 123 4567']
  ])('normalises %s', (input, out) => expect(normalizeGhPhone(input)).toBe(out));

  it.each(['', '12345', '024000000', '+2332400000000', '0840000000', '+44 20 7946 0000'])('rejects %s', input =>
    expect(normalizeGhPhone(input)).toBeNull()
  );

  it('checks emails loosely', () => {
    expect(isEmail('kwame@email.com')).toBe(true);
    expect(isEmail('kwame@email')).toBe(false);
    expect(isEmail('not an email')).toBe(false);
  });
});

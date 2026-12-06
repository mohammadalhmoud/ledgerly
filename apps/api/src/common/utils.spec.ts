import { Prisma } from '@prisma/client';
import { formatDocNumber, money, toDateOnly, zero } from './utils';

describe('toDateOnly', () => {
  it('normalizes a date-time string to midnight UTC', () => {
    expect(toDateOnly('2026-12-06T23:45:12.000Z').toISOString()).toBe('2026-12-06T00:00:00.000Z');
  });

  it('keeps a date-only string on the same day', () => {
    expect(toDateOnly('2026-01-31').toISOString()).toBe('2026-01-31T00:00:00.000Z');
  });

  it('drops the time component of a Date', () => {
    const value = new Date('2026-07-04T18:30:00.000Z');
    expect(toDateOnly(value).toISOString()).toBe('2026-07-04T00:00:00.000Z');
  });
});

describe('formatDocNumber', () => {
  it('pads numbers to four digits by default', () => {
    expect(formatDocNumber('INV', 7)).toBe('INV-0007');
  });

  it('does not truncate numbers wider than the padding', () => {
    expect(formatDocNumber('JE', 12345)).toBe('JE-12345');
  });

  it('honours a custom width', () => {
    expect(formatDocNumber('BILL', 3, 6)).toBe('BILL-000003');
  });
});

describe('money', () => {
  it('rounds half up to two decimal places', () => {
    expect(money('10.005').toFixed(2)).toBe('10.01');
    expect(money(2.344).toFixed(2)).toBe('2.34');
  });

  it('keeps decimal precision instead of floating point drift', () => {
    expect(money('0.1').plus(money('0.2')).toFixed(2)).toBe('0.30');
  });
});

describe('zero', () => {
  it('returns a decimal zero', () => {
    expect(zero()).toBeInstanceOf(Prisma.Decimal);
    expect(zero().toFixed(2)).toBe('0.00');
  });
});

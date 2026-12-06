import { describe, it, expect } from 'vitest';
import { convert } from '../../src/screens/forex.js';
import { statementCsv } from '../../src/screens/history.js';
import { NOW } from './helpers.js';

describe('forex', () => {
  it('converts from cedis using the rate per cedi', () => {
    expect(convert(1000, 'GHS', 'USD')).toBeCloseTo(83.5, 6);
  });

  it('converts between two foreign currencies through cedis', () => {
    // 100 USD is 100 / 0.0835 cedis, which is that times 0.0658 in pounds.
    expect(convert(100, 'USD', 'GBP')).toBeCloseTo((100 / 0.0835) * 0.0658, 6);
  });

  it('round-trips', () => {
    expect(convert(convert(250, 'GHS', 'NGN'), 'NGN', 'GHS')).toBeCloseTo(250, 6);
  });

  it('refuses unknown currencies', () => {
    expect(convert(1, 'GHS', 'XXX')).toBeNaN();
  });
});

describe('statement export', () => {
  it('writes a header, signed amounts and escapes commas and quotes', () => {
    const csv = statementCsv([
      { id: 'a1', ts: NOW, name: 'Pizza, "large"', cat: 'Food', amt: -1250.5 },
      { id: 'b2', ts: NOW, name: 'Salary', cat: 'Income', amt: 3200, pending: true }
    ]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Date,Time,Description,Category,Amount (GHS),Status,Reference');
    expect(lines[1]).toBe('2026-12-06,9:41,"Pizza, ""large""",Food,-1250.50,Completed,FNL-20261206-00A1');
    expect(lines[2]).toBe('2026-12-06,9:41,Salary,Income,3200.00,Queued,FNL-20261206-00B2');
  });
});

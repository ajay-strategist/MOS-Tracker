import { describe, expect, it } from 'vitest';
import { normalizePhoneNumber } from '../src/common/phone';

describe('normalizePhoneNumber', () => {
  it('normalizes 10-digit Indian numbers to +91', () => {
    expect(normalizePhoneNumber('9876543210')).toBe('+919876543210');
    expect(normalizePhoneNumber(' 98765-43210 ')).toBe('+919876543210');
  });

  it('normalizes leading 0 11-digit numbers to +91', () => {
    expect(normalizePhoneNumber('09876543210')).toBe('+919876543210');
  });

  it('preserves valid E.164 international numbers', () => {
    expect(normalizePhoneNumber('+1 415 555 0199')).toBe('+14155550199');
  });

  it('rejects empty or invalid phone numbers', () => {
    expect(() => normalizePhoneNumber('')).toThrow();
    expect(() => normalizePhoneNumber('12345')).toThrow();
  });
});

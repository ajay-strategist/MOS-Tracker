import { ValidationError } from './errors';

/**
 * Normalizes a phone number into canonical E.164-like digits with leading '+'.
 * Defaults 10-digit local Indian numbers to '+91' unless a country code is already provided.
 */
export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ValidationError('Phone number is required');
  }

  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (hasPlus) {
    if (digits.length < 10 || digits.length > 15) {
      throw new ValidationError(`Invalid international phone number: ${raw}`);
    }
    return `+${digits}`;
  }

  if (digits.length === 10) {
    return `+91${digits}`;
  }

  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }

  if (digits.length >= 11 && digits.length <= 15) {
    return `+${digits}`;
  }

  throw new ValidationError(`Invalid phone number format: ${raw}`);
}

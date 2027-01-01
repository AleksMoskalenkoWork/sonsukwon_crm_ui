import { describe, expect, it } from 'vitest';

import { extractErrorMessage } from './error.util';

describe('extractErrorMessage', () => {
  const fallback = 'Сталася помилка';

  it('extracts message from Error instances', () => {
    expect(extractErrorMessage(new Error('Network timeout'), fallback)).toBe('Network timeout');
    expect(extractErrorMessage(new Error('   '), fallback)).toBe(fallback);
  });

  it('extracts non-empty string errors', () => {
    expect(extractErrorMessage('Custom error', fallback)).toBe('Custom error');
    expect(extractErrorMessage('   ', fallback)).toBe(fallback);
  });

  it('extracts message property from unknown error-like objects', () => {
    expect(extractErrorMessage({ message: 'RLS policy denied' }, fallback)).toBe(
      'RLS policy denied',
    );
    expect(extractErrorMessage({ message: '  ' }, fallback)).toBe(fallback);
    expect(extractErrorMessage({ message: 404 }, fallback)).toBe(fallback);
  });

  it('returns fallback for null, undefined, numbers, and plain objects', () => {
    expect(extractErrorMessage(null, fallback)).toBe(fallback);
    expect(extractErrorMessage(undefined, fallback)).toBe(fallback);
    expect(extractErrorMessage(500, fallback)).toBe(fallback);
    expect(extractErrorMessage({}, fallback)).toBe(fallback);
  });
});

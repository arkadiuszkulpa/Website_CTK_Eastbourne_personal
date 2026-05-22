import { describe, expect, it } from 'vitest';

import { normalizeMailtoHref } from '../src/lib/mailLinks';

describe('normalizeMailtoHref', () => {
  it('wraps a bare email', () => {
    expect(normalizeMailtoHref('user@example.org')).toBe('mailto:user@example.org');
  });

  it('trims whitespace', () => {
    expect(normalizeMailtoHref('  user@example.org  ')).toBe('mailto:user@example.org');
    expect(normalizeMailtoHref('mailto:user@example.org')).toBe('mailto:user@example.org');
    expect(normalizeMailtoHref(' mailto:user@example.org\t')).toBe('mailto:user@example.org');
  });

  it('collapses duplicated mailto: prefixes case-insensitively', () => {
    expect(normalizeMailtoHref('mailto:mailto:user@example.org')).toBe('mailto:user@example.org');
    expect(normalizeMailtoHref('MAILTO:mailto:user@example.org')).toBe('mailto:user@example.org');
  });

  it('preserves query string on remainder', () => {
    expect(normalizeMailtoHref('mailto:user@example.org?subject=Hello')).toBe(
      'mailto:user@example.org?subject=Hello',
    );
  });

  it('returns empty string for empty-ish input', () => {
    expect(normalizeMailtoHref('')).toBe('');
    expect(normalizeMailtoHref('   ')).toBe('');
    expect(normalizeMailtoHref('mailto:')).toBe('');
    expect(normalizeMailtoHref('mailto:mailto:')).toBe('');
  });

  it('preserves plausible local-part casing', () => {
    expect(normalizeMailtoHref('mailto:User_Name@Example.ORG')).toBe('mailto:User_Name@Example.ORG');
  });
});

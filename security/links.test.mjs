import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safeLink } from '../src/safeLink.ts';

test('valid policy URL remains navigable', () => {
  assert.equal(safeLink('https://example.org/policy?id=2'), 'https://example.org/policy?id=2');
});
test('unsafe schemes, credentials, controls and relative links are never clickable', () => {
  for (const value of ['javascript:void(0)', 'data:text/plain,example', '//example.org',
      'https://name:password@example.org', 'https://example.org\n', 'https://example.org\\a',
      '',null,undefined]) assert.equal(safeLink(value), undefined);
});

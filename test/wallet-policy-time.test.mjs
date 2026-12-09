import assert from 'node:assert/strict';
import test from 'node:test';

import { timeRestrictionProblems } from '../lib/wallet-policy.ts';

const form = (start, end, days = '') => ({ allowed_hours_start: start, allowed_hours_end: end, allowed_days: days });

test('a window the keystore reads is saved', () => {
  for (const [start, end] of [['9', '17'], ['22', '6'], ['0', '23'], ['23', '0'], ['', '']]) {
    assert.deepEqual(timeRestrictionProblems(form(start, end)), [], `${start}-${end}`);
  }
  assert.deepEqual(timeRestrictionProblems(form('', '', '1,2,3,4,5')), []);
  assert.deepEqual(timeRestrictionProblems(form('9', '17', '1, 7')), []);
});

test('a window under which the wallet would sign nothing is not saved', () => {
  // the two forms found in stored policies: neither is "the whole day"
  assert.equal(timeRestrictionProblems(form('0', '24')).length, 1);
  assert.equal(timeRestrictionProblems(form('2', '2')).length, 1);
  for (const [start, end] of [['9', ''], ['', '17'], ['-1', '5'], ['9.5', '17'], ['9', '170']]) {
    assert.equal(timeRestrictionProblems(form(start, end)).length, 1, `${start}-${end}`);
  }
});

test('days are 1 to 7', () => {
  for (const days of ['0', '8', '1,,2', 'mon', '1;2']) {
    assert.equal(timeRestrictionProblems(form('', '', days)).length, 1, days);
  }
});

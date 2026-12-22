import assert from 'node:assert/strict';
import test from 'node:test';
import { rankName, scoreFor } from '../lib/score.js';

test('the middle of the G is 100 and it falls off evenly both ways', () => {
  assert.equal(scoreFor(50), 100);
  assert.equal(scoreFor(53), 91);
  assert.equal(scoreFor(47), 91);
  assert.equal(scoreFor(0), 0);
  assert.equal(scoreFor(100), 0);
});

test('rank names', () => {
  assert.deepEqual([100, 95, 94, 85, 70, 50, 49].map(rankName),
    ['Dead centre', 'Dead centre', 'Clean split', 'Clean split', 'Grand', 'Near enough', 'Missed the G']);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestPair, middle, totals } from '../site/basket.js';

const line = (count, mid, prices) => ({ count, middle: mid, prices: new Map(Object.entries(prices).map(([s, p]) => [+s, p])) });

test('najjeftinija je ona u kojoj cela korpa košta najmanje, sa količinama', () => {
  const t = totals([line(2, 100, { 0: 90, 1: 110 }), line(1, 50, { 0: 80, 1: 20 })], [0, 1]);
  assert.deepEqual(t.map(x => [x.shop, x.found]), [[1, 240], [0, 260]]);
});
test('prodavnica koja nešto nema ne pobeđuje zato što to ne naplaćuje', () => {
  const t = totals([line(1, 100, { 0: 100, 1: 95 }), line(1, 500, { 0: 480 }), line(1, 10, { 0: 10, 1: 10 })], [0, 1]);
  assert.deepEqual(t.map(x => [x.shop, x.found, x.guess, x.missing]), [[0, 590, 0, []], [1, 105, 500, [1]]]);
});
test('prodavnica koja nema više od trećine korpe ide na kraj, ma koliko izgledala jeftino', () => {
  const t = totals([line(1, 10, { 0: 90, 1: 5 }), line(1, 10, { 0: 90 }), line(1, 10, { 0: 90 })], [0, 1]);
  assert.deepEqual(t.map(x => [x.shop, x.few]), [[0, false], [1, true]]);
});
test('prodavnica koja nema ništa se ne prikazuje', () => assert.equal(totals([line(1, 10, { 0: 10 })], [0, 1]).length, 1));
test('podela na dve prodavnice', () => {
  const lines = [line(1, 100, { 0: 50, 1: 100, 2: 90 }), line(2, 100, { 0: 100, 1: 40, 2: 90 }), line(1, 70, {})];
  assert.deepEqual(bestPair(lines, [0, 1, 2]), { total: 50 + 80 + 70, where: [0, 1, null], shops: [0, 1] });
  assert.equal(bestPair([line(1, 10, { 0: 1, 1: 5 })], [0, 1]), null); // the second one would not help
});
test('sredina', () => assert.deepEqual([middle([3, 1, 2]), middle([1, 2, 3, 4])], [2, 2.5]));

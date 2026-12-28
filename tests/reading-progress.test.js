const test = require('node:test');
const assert = require('node:assert/strict');
const { getCountedQuantity, getMissingParts, updateCount } = require('../reading-progress.js');

function part(quantity = 3) {
  return { id: '3001', quantity };
}

test('validation confirms the entered count without changing it', () => {
  const item = part();
  assert.equal(getCountedQuantity(item), 3);
  assert.notEqual(item.countChecked, true);
  assert.deepEqual(getMissingParts([item]), []);

  updateCount(item, 'decrement');
  assert.equal(getCountedQuantity(item), 2);
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 1);
  updateCount(item, 'decrement');
  assert.equal(getCountedQuantity(item), 1);
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 2);
});

test('validation marks a full expected quantity as checked', () => {
  const item = part(4);
  assert.equal(getCountedQuantity(item), 4);
  updateCount(item, 'validate');
  assert.equal(item.countChecked, true);
  assert.deepEqual(getMissingParts([item]), []);
});

test('the correct action restores the expected quantity and confirms it', () => {
  const item = part(4);
  updateCount(item, 'decrement');
  updateCount(item, 'correct');
  assert.equal(getCountedQuantity(item), 4);
  assert.equal(item.countChecked, true);
  assert.equal(item.countTouched, true);
  assert.deepEqual(getMissingParts([item]), []);
});

test('editing a validated count makes it pending again', () => {
  const item = part(4);
  updateCount(item, 'validate');
  updateCount(item, 'increment');
  assert.equal(item.countedQuantity, 4);
  assert.equal(item.countChecked, false);
  updateCount(item, 'validate');
  assert.equal(item.countChecked, true);
  assert.deepEqual(getMissingParts([item]), []);
});

test('the count stays within zero and the expected quantity', () => {
  const item = part(2);
  assert.equal(getCountedQuantity(item), 2);
  updateCount(item, 'decrement');
  assert.equal(item.countedQuantity, 1);
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 1);
  updateCount(item, 'decrement');
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 2);

  updateCount(item, 'increment');
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 1);
});

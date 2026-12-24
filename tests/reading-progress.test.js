const test = require('node:test');
const assert = require('node:assert/strict');
const { getCountedQuantity, getMissingParts, updateCount } = require('../reading-progress.js');

function part(quantity = 3) {
  return { id: '3001', quantity };
}

test('a shortage is listed only after validating that part count', () => {
  const item = part();
  assert.equal(getCountedQuantity(item), 0);
  assert.notEqual(item.countChecked, true);
  assert.deepEqual(getMissingParts([item]), []);

  updateCount(item, 'correct');
  assert.equal(getCountedQuantity(item), 3);
  updateCount(item, 'decrement');
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 1);
  updateCount(item, 'decrement');
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 2);
});

test('all correct restores the expected quantity after noting shortages', () => {
  const item = part(4);
  updateCount(item, 'increment');
  updateCount(item, 'validate');
  updateCount(item, 'correct');
  assert.equal(item.countedQuantity, 4);
  assert.equal(item.countChecked, true);
  assert.deepEqual(getMissingParts([item]), []);
});

test('the count stays within zero and the expected quantity', () => {
  const item = part(2);
  updateCount(item, 'decrement');
  assert.equal(item.countedQuantity, 0);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 2);

  updateCount(item, 'increment');
  assert.deepEqual(getMissingParts([item]), []);
  updateCount(item, 'validate');
  assert.equal(getMissingParts([item])[0].missingQuantity, 1);
});

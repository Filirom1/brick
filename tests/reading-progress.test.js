const test = require('node:test');
const assert = require('node:assert/strict');
const { getCountedQuantity, getMissingParts, getRemainingQuantity, isInventoryComplete, isInventoryChecked, getNextUnverifiedPart, updateCount } = require('../reading-progress.js');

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
  assert.equal(getRemainingQuantity([item]), 4);
  updateCount(item, 'validate');
  assert.equal(item.countChecked, true);
  assert.equal(getRemainingQuantity([item]), 0);
  assert.deepEqual(getMissingParts([item]), []);
});

test('remaining quantity counts unchecked pieces but not confirmed missing pieces', () => {
  const complete = part(4);
  updateCount(complete, 'validate');
  const missing = part(3);
  updateCount(missing, 'decrement');
  updateCount(missing, 'validate');
  const unchecked = part(2);
  assert.equal(getRemainingQuantity([complete, missing, unchecked]), 2);
  assert.equal(getMissingParts([complete, missing, unchecked])[0].missingQuantity, 1);
});

test('a bag is complete only when every non-empty part count is checked and full', () => {
  const first = part(2);
  const second = part(4);
  assert.equal(isInventoryComplete([]), false);
  assert.equal(isInventoryComplete([first, second]), false);

  updateCount(first, 'validate');
  updateCount(second, 'decrement');
  updateCount(second, 'validate');
  assert.equal(isInventoryComplete([first, second]), false);

  updateCount(second, 'correct');
  assert.equal(isInventoryComplete([first, second]), true);
});

test('a bag is checked when every part is validated, even if some are missing', () => {
  const first = part(2);
  const second = part(4);
  assert.equal(isInventoryChecked([]), false);
  updateCount(first, 'validate');
  updateCount(second, 'decrement');
  updateCount(second, 'validate');
  assert.equal(isInventoryChecked([first, second]), true);
  assert.equal(isInventoryComplete([first, second]), false);
});

test('the next bag part to check is the first unchecked or confirmed-missing part', () => {
  const checked = part(2);
  updateCount(checked, 'validate');
  const missing = part(3);
  updateCount(missing, 'decrement');
  updateCount(missing, 'validate');
  const unchecked = part(1);
  assert.equal(getNextUnverifiedPart([checked, missing, unchecked]), missing);
  assert.equal(getNextUnverifiedPart([checked]), null);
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

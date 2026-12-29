const test = require('node:test');
const assert = require('node:assert/strict');
const { addByElementId, removeByKeys, applyToApiInventory } = require('../inventory-edits.js');

function part(id, quantity, options = {}) {
  return {
    id,
    elementIds: [id, ...(options.elementIds || [])],
    colorId: options.colorId || '',
    quantity,
    bagId: options.bagId || '',
    isSpare: false,
    key: `${id}::${options.colorId || ''}`,
  };
}

test('adding an existing primary or alternate Element ID increments its quantity', () => {
  const inventory = [part('3001', 2, { elementIds: ['3002'], bagId: 'bag-a', colorId: '5' })];
  const result = addByElementId(inventory, '3002', 'bag-a', {});
  assert.equal(result.item.quantity, 3);
  assert.equal(result.addedToExisting, true);
  assert.equal(result.edits[result.item.key].quantityDelta, 1);
});

test('new Element IDs are added and repeated additions accumulate', () => {
  const inventory = [];
  let edits = {};
  const first = addByElementId(inventory, '4000', '', edits);
  edits = first.edits;
  const second = addByElementId(inventory, '4000', '', edits);
  assert.equal(inventory.length, 1);
  assert.equal(second.item.quantity, 2);
  assert.equal(second.item.image, 'https://cdn.rebrickable.com/media/parts/elements/4000.jpg');
});

test('same-set API reloads preserve local quantities, additions, deletions, and bag assignments', () => {
  const apiInventory = [part('3001', 3), part('3002', 2)];
  const currentInventory = apiInventory.map((item) => ({ ...item }));
  currentInventory[0].bagId = 'bag-a';
  let edits = {};
  edits = addByElementId(currentInventory, '3001', 'bag-a', edits).edits;
  const removed = removeByKeys(currentInventory, new Set(['3002::']), edits);
  edits = removed.edits;
  edits = addByElementId(removed.inventory, '4000', '', edits).edits;
  edits = addByElementId(removed.inventory, '4000', '', edits).edits;

  const reloaded = applyToApiInventory(
    [part('3001', 5), part('3002', 2)],
    removed.inventory,
    [{ id: 'bag-a', name: 'Bag A' }],
    edits,
  );
  assert.equal(reloaded.find((item) => item.id === '3001').quantity, 6);
  assert.equal(reloaded.find((item) => item.id === '3001').bagId, 'bag-a');
  assert.equal(reloaded.some((item) => item.id === '3002'), false);
  assert.equal(reloaded.find((item) => item.id === '4000').quantity, 2);
});

test('re-adding a deleted ID restores it as one manual part', () => {
  const original = part('3001', 4);
  const removed = removeByKeys([original], new Set([original.key]), {});
  const restored = addByElementId(removed.inventory, '3001', '', removed.edits);
  const reloaded = applyToApiInventory([part('3001', 4)], restored.item ? [restored.item] : [], [], restored.edits);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].quantity, 1);
});

test('rejects invalid Element IDs', () => {
  assert.throws(() => addByElementId([], 'P3001', '', {}), /numeric Element ID/);
});

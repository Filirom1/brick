const test = require('node:test');
const assert = require('node:assert/strict');
const {
  addByElementId,
  setQuantityByKey,
  removeByKeys,
  applyToApiInventory,
  getInventoryDifferences,
  reconcileInventory,
} = require('../inventory-edits.js');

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

test('adding a chosen quantity applies it to new and existing Element IDs', () => {
  const inventory = [part('3001', 2)];
  const existing = addByElementId(inventory, '3001', '', {}, 4);
  assert.equal(existing.item.quantity, 6);

  const added = addByElementId(inventory, '4000', '', existing.edits, 3);
  assert.equal(added.item.quantity, 3);
  assert.equal(added.edits[added.item.key].quantityDelta, 3);

  const reloaded = applyToApiInventory([part('3001', 2)], inventory, [], added.edits);
  assert.equal(reloaded.find((item) => item.id === '3001').quantity, 6);
  assert.equal(reloaded.find((item) => item.id === '4000').quantity, 3);
});

test('adding a chosen quantity rejects non-positive or fractional amounts', () => {
  assert.throws(() => addByElementId([], '3001', '', {}, 0), /positive whole numbers/);
  assert.throws(() => addByElementId([], '3001', '', {}, 1.5), /positive whole numbers/);
});

test('updating a part quantity persists the exact value after API reload', () => {
  const inventory = [part('3001', 4)];
  inventory[0].countChecked = true;
  inventory[0].countedQuantity = 4;
  const result = setQuantityByKey(inventory, '3001::', 2, {});
  assert.equal(result.item.quantity, 2);
  assert.equal(result.item.countChecked, false);
  assert.equal('countedQuantity' in result.item, false);
  assert.equal(result.edits[result.item.key].quantityOverride, 2);

  const reloaded = applyToApiInventory([part('3001', 4)], result.inventory, [], result.edits);
  assert.equal(reloaded[0].quantity, 2);
});

test('setting the current quantity leaves the part and its count validation unchanged', () => {
  const inventory = [part('3001', 2)];
  inventory[0].countChecked = true;
  const result = setQuantityByKey(inventory, '3001::', 2, {});
  assert.equal(result.changed, false);
  assert.equal(result.item.countChecked, true);
  assert.deepEqual(result.edits, {});
});

test('setting a manually added part quantity persists it after API reload', () => {
  const inventory = [];
  const added = addByElementId(inventory, '4000', '', {});
  const result = setQuantityByKey(inventory, added.item.key, 3, added.edits);
  const reloaded = applyToApiInventory([], result.inventory, [], result.edits);
  assert.equal(reloaded[0].quantity, 3);
});

test('rejects invalid quantities', () => {
  const inventory = [part('3001', 2)];
  assert.throws(() => setQuantityByKey(inventory, '3001::', 0, {}), /positive whole numbers/);
  assert.throws(() => setQuantityByKey(inventory, '3001::', 1.5, {}), /positive whole numbers/);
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

test('inventory differences show official additions, removals, and quantity changes', () => {
  const differences = getInventoryDifferences(
    [part('3001', 4), part('3002', 2), part('3004', 1)],
    [part('3001', 2), part('3003', 3)],
  );
  assert.deepEqual(differences.map(({ key, localQuantity, officialQuantity, difference }) => ({
    key,
    localQuantity,
    officialQuantity,
    difference,
  })), [
    { key: '3001::', localQuantity: 2, officialQuantity: 4, difference: 2 },
    { key: '3002::', localQuantity: 0, officialQuantity: 2, difference: 2 },
    { key: '3004::', localQuantity: 0, officialQuantity: 1, difference: 1 },
    { key: '3003::', localQuantity: 3, officialQuantity: 0, difference: -3 },
  ]);
});

test('reconciliation applies only selected official changes and persists the resulting local inventory', () => {
  const official = [part('3001', 3), part('3002', 2)];
  const local = [part('3001', 4, { bagId: 'bag-a' }), part('4000', 2)];
  const result = reconcileInventory(official, local, [{ id: 'bag-a' }], new Set(['3001::']));

  assert.deepEqual(result.inventory.map(({ id, quantity, bagId }) => ({ id, quantity, bagId })), [
    { id: '3001', quantity: 3, bagId: 'bag-a' },
    { id: '4000', quantity: 2, bagId: '' },
  ]);
  const reloaded = applyToApiInventory(official, result.inventory, [{ id: 'bag-a' }], result.edits);
  assert.deepEqual(reloaded.map(({ id, quantity, bagId }) => ({ id, quantity, bagId })), [
    { id: '3001', quantity: 3, bagId: 'bag-a' },
    { id: '4000', quantity: 2, bagId: '' },
  ]);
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

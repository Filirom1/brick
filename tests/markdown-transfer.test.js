const test = require('node:test');
const assert = require('node:assert/strict');
const transfer = require('../markdown-transfer.js');

const state = {
  setId: '10333-1',
  bags: [{ id: 'bag-a', name: 'Main bag' }],
  inventory: [
    { id: '6336535', elementIds: ['6336535', '6254106'], quantity: 5, bagId: 'bag-a', colorId: '1', name: 'Plate 1 x 2 with 1 Stud', color: 'Bright Red' },
    { id: '6284585', quantity: 2, bagId: '', name: 'Tile 2 x 2', color: 'Bright Blue' },
  ],
};

test('Markdown exports and imports readable part names, colors, quantities, and # identifiers', () => {
  const markdown = transfer.serialize(state);
  assert.match(markdown, /Plate 1 x 2 with 1 Stud \| Bright Red \| #6336535 #6254106 \| × 5/);
  assert.match(markdown, /Tile 2 x 2 \| Bright Blue \| #6284585 \| × 2/);
  assert.doesNotMatch(markdown, /element_ids?:|Element ID/);
  const imported = transfer.deserialize(markdown);
  assert.equal(imported.setId, state.setId);
  const importedPart = imported.inventory.find(({ id }) => id === '6336535');
  assert.deepEqual(importedPart.elementIds, ['6336535', '6254106']);
  assert.equal(importedPart.name, 'Plate 1 x 2 with 1 Stud');
  assert.equal(importedPart.image, 'https://cdn.rebrickable.com/media/parts/elements/6254106.jpg');
  assert.equal(importedPart.color, 'Bright Red');
  assert.equal(markdown.includes('design_id:'), false);
  assert.deepEqual(imported.inventory.map(({ id, quantity, bagId }) => ({
    id, quantity, bagName: imported.bags.find((bag) => bag.id === bagId)?.name || '',
  })), [
    { id: '6284585', quantity: 2, bagName: '' },
    { id: '6336535', quantity: 5, bagName: 'Main bag' },
  ]);
});

test('Markdown exports the set name and LEGO instructions link, then restores the set name', () => {
  const markdown = transfer.serialize({
    ...state,
    setName: 'Cozy Fall Forest Cabin',
    instructionsUrl: 'https://www.lego.com/en-us/service/buildinginstructions/10333',
  });
  assert.match(markdown, /^# 10333-1 — Cozy Fall Forest Cabin/m);
  assert.match(markdown, /\[LEGO building instructions PDF\]\(https:\/\/www\.lego\.com\/en-us\/service\/buildinginstructions\/10333\)/);
  const imported = transfer.deserialize(markdown);
  assert.equal(imported.setName, 'Cozy Fall Forest Cabin');
  assert.equal(imported.setId, state.setId);
});

test('Markdown export omits spare parts and fails when only spares are present', () => {
  const spare = { ...state.inventory[0], name: 'Spare part', isSpare: true };
  const markdown = transfer.serialize({ ...state, inventory: [...state.inventory, spare] });
  assert.doesNotMatch(markdown, /Spare part/);
  assert.throws(() => transfer.serialize({ ...state, inventory: [spare] }), /no regular parts/i);
});

test('Markdown import keeps compatibility with the earlier explicit format', () => {
  const imported = transfer.deserialize('# 10333-1\n\n## Unsorted\n- [ ] element_id: `3001` × 2 · element_ids: `3001,3002`');
  assert.deepEqual(imported.inventory.map(({ id, elementIds, quantity }) => ({ id, elementIds, quantity })), [
    { id: '3001', elementIds: ['3001', '3002'], quantity: 2 },
  ]);
});

test('Markdown marks part numbers with P and round-trips them without treating them as Element IDs', () => {
  const markdown = transfer.serialize({
    setId: '10333-1',
    bags: [],
    inventory: [{ id: 'P5483a', designId: '5483a', elementIds: [], name: 'Helmet Orc', color: 'Pearl Titanium', quantity: 1 }],
  });
  assert.match(markdown, /Helmet Orc \| Pearl Titanium \| P5483a \| × 1/);
  const imported = transfer.deserialize(markdown).inventory[0];
  assert.equal(imported.id, 'P5483a');
  assert.deepEqual(imported.elementIds, []);
});

test('Markdown import rejects untyped legacy IDs', () => {
  assert.throws(() => transfer.deserialize('# 10333-1\n\n## Unsorted\n- [ ] `3001` × 2'), /No parts found/);
});

test('Markdown preserves pipes and backslashes in names and colors', () => {
  const markdown = transfer.serialize({
    setId: 'set-1',
    bags: [],
    inventory: [{ id: '3001', name: 'Part | A\\B', color: 'Red | blue', quantity: 1 }],
  });
  const imported = transfer.deserialize(markdown).inventory[0];
  assert.equal(imported.name, 'Part | A\\B');
  assert.equal(imported.color, 'Red | blue');
});

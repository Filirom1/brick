const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize } = require('../part-normalization.js');

test('Rebrickable inventory rows use top-level element_id instead of nested part_num', () => {
  const item = normalize({
    part: {
      part_num: '78258',
      name: 'Bar 2L with Stop in Center',
      part_img_url: 'https://cdn.rebrickable.com/media/parts/elements/6371584.jpg',
    },
    color: { id: 0, name: 'Black', rgb: '05131D' },
    quantity: 1,
    element_id: '6371584',
  });
  assert.equal(item.id, '6371584');
  assert.equal(item.designId, '78258');
  assert.deepEqual(item.elementIds, ['6371584']);
  assert.equal(item.key, '6371584::0');
  assert.equal(item.color, 'Black');
  assert.equal(item.colorRgb, '05131D');
  assert.equal(item.image, 'https://cdn.rebrickable.com/media/parts/elements/6371584.jpg');
});

test('spare parts are marked and kept separate from regular inventory rows', () => {
  const row = {
    element_id: '3001001',
    part: { part_num: '3001', name: 'Brick 2 x 4' },
    color: { id: 1, name: 'White' },
    quantity: 1,
  };
  const regular = normalize(row);
  const spare = normalize({ ...row, is_spare: true });

  assert.equal(regular.isSpare, false);
  assert.equal(spare.isSpare, true);
  assert.notEqual(regular.key, spare.key);
});

test('part numbers without an element_id use a P prefix instead of the inventory row id', () => {
  const item = normalize({
    id: 23634569,
    part: {
      part_num: '5483a',
      name: 'Helmet Orc with Straight Nose Protector (Sam)',
      part_img_url: 'https://cdn.rebrickable.com/media/parts/photos/148/5483d-148-example.jpg',
    },
    color: { id: 1103, name: 'Pearl Titanium' },
    quantity: 1,
    element_id: null,
  });
  assert.equal(item.id, 'P5483a');
  assert.equal(item.designId, '5483a');
  assert.deepEqual(item.elementIds, []);
  assert.equal(item.image, 'https://cdn.rebrickable.com/media/parts/photos/148/5483d-148-example.jpg');
});

test('an image Element ID is used when the inventory row does not provide one', () => {
  const item = normalize({
    part: { part_num: '3001', part_img_url: 'https://example.test/media/parts/elements/6032361.jpg' },
    element_id: null,
  });
  assert.equal(item.id, '6032361');
  assert.deepEqual(item.elementIds, ['6032361']);
});

test('inventory rows without an element_id, image Element ID, or part number are rejected', () => {
  assert.throws(() => normalize({ part: { name: 'Unknown part' }, id: '27482960' }), /missing both element_id and part_num/);
});

test('image URL and secondary Element ID use the image-specific identifier', () => {
  const item = normalize({
    part: { part_num: '3001', part_img_url: 'https://example.test/media/parts/elements/6032361.jpg' },
    element_id: '6032360',
  });
  assert.equal(item.image, 'https://example.test/media/parts/elements/6032361.jpg');
  assert.deepEqual(item.elementIds, ['6032360', '6032361']);
});

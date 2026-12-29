const test = require('node:test');
const assert = require('node:assert/strict');
const { fromPaddleResult, parseElementIds, parseRows, associateQuantities, missingParts, nearbyElementId } = require('../ocr/parse.js');

const row = (...texts) => texts.map((text) => ({ text }));

test('adapts PaddleOCR lines, confidence, and boxes for inventory parsing', () => {
  assert.deepEqual(fromPaddleResult({
    text: '4x\n6155821',
    lines: [
      [{ text: '4x', confidence: 0.94, box: { x: 10, y: 12, width: 18, height: 9 } }],
      [{ text: '6155821', confidence: 0.81, box: { x: 12, y: 25, width: 58, height: 11 } }],
    ],
  }), {
    text: '4x\n6155821',
    words: [
      { text: '4x', confidence: 94, bbox: { x0: 10, y0: 12, x1: 28, y1: 21 } },
      { text: '6155821', confidence: 81, bbox: { x0: 12, y0: 25, x1: 70, y1: 36 } },
    ],
  });
});

test('extracts unique Element IDs without using printed quantities', () => {
  assert.deepEqual(
    parseElementIds('4x 1234567\n1234567\n12x 7654321'),
    ['1234567', '7654321'],
  );
});

test('parses quantity before or after a numeric reference, including one-piece rows', () => {
  assert.deepEqual(parseRows([
    row('1x 6155821'),
    row('12 × 6248500'),
    row('6505201 x 2'),
    row('6155822'),
  ]), {
    parts: [
      { id: '6155821', quantity: 1 },
      { id: '6248500', quantity: 12 },
      { id: '6505201', quantity: 2 },
      { id: '6155822', quantity: 1 },
    ],
    unrecognized: 0,
  });
});

test('reads quantity and Element ID split over OCR lines', () => {
  assert.deepEqual(parseRows('1x\n6155821\n2x\n6248500'), {
    parts: [
      { id: '6155821', quantity: 1 },
      { id: '6248500', quantity: 2 },
    ],
    unrecognized: 0,
  });
});

test('associates a nearby printed quantity with its unique Element ID', () => {
  const parsed = associateQuantities(parseRows('4112982'), [
    { text: '4x', bbox: { x0: 12, y0: 10, x1: 32, y1: 21 } },
    { text: '4112982', bbox: { x0: 10, y0: 27, x1: 70, y1: 40 } },
  ]);
  assert.deepEqual(parsed.parsed.parts, [{ id: '4112982', quantity: 4 }]);
  assert.deepEqual(parsed.associations, [{
    id: '4112982',
    quantity: 4,
    idBox: { x0: 10, y0: 27, x1: 70, y1: 40 },
    quantityBox: { x0: 12, y0: 10, x1: 32, y1: 21 },
  }]);
});

test('finds suspicious IDs one digit substitution, insertion, or deletion from a known ID', () => {
  assert.equal(nearbyElementId('306226', new Set(['306224'])), '306224');
  assert.equal(nearbyElementId('628188', new Set(['6284188'])), '6284188');
  assert.equal(nearbyElementId('201226', new Set(['241226'])), '241226');
  assert.equal(nearbyElementId('306226', new Set(['306299'])), null);
});

test('combines duplicate references and counts lines that cannot be read', () => {
  assert.deepEqual(parseRows([
    row('2x 6155821'),
    row('1x', '6155821'),
    row('Brick, red'),
  ]), {
    parts: [{ id: '6155821', quantity: 3 }],
    unrecognized: 1,
  });

  test('offers only quantities missing from regular inventory, summing duplicate entries', () => {
    assert.deepEqual(missingParts([
      { id: '6155821', quantity: 5 },
      { id: '6248500', quantity: 2 },
      { id: '6505202', quantity: 150 },
    ], [
      { id: '6155821', elementIds: ['6155821'], quantity: 3 },
      { id: 'other', elementIds: ['6155821'], quantity: 1 },
      { id: '6248500', quantity: 8, isSpare: true },
    ]), [
      { id: '6155821', quantity: 1, scannedQuantity: 5 },
      { id: '6248500', quantity: 2, scannedQuantity: 2 },
      { id: '6505202', quantity: 150, scannedQuantity: 150 },
    ]);
  });

  test('preserves OCR confidence while reconciling scanned quantities', () => {
    assert.deepEqual(missingParts([
      { id: '6155821', quantity: 3, confidence: 42 },
    ], []), [
      { id: '6155821', quantity: 3, scannedQuantity: 3, confidence: 42 },
    ]);
  });

  test('ignores numeric references shorter than six digits', () => {
    assert.deepEqual(parseRows('1x 3001\n12345'), {
      parts: [],
      unrecognized: 2,
    });
  });
});

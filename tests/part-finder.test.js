const test = require('node:test');
const assert = require('node:assert/strict');
const finder = require('../part-finder.js');

const colors = new Map([
  ['id:1', { name: 'Red', rgb: 'C91A09' }],
  ['id:2', { name: 'Dark red', rgb: 'C91A40' }],
]);

test('parses two- and three-axis part dimensions from catalog names', () => {
  assert.deepEqual(finder.parseDimensions('Plate 2 x 4'), [2, 4, 1]);
  assert.deepEqual(finder.parseDimensions('Brick 1 × 2 × 3'), [1, 2, 9]);
  assert.deepEqual(finder.parseDimensions('Brick 1 x 1'), [1, 1, 3]);
  assert.deepEqual(finder.parseDimensions('Brick Special 1 x 2 x 1 1/3'), [1, 2, 4]);
  assert.deepEqual(finder.parseDimensions('Plate Special 16 x 17 x 2/3'), [16, 17, 2]);
  assert.equal(finder.parseDimensions('Round plate'), null);
});

test('returns exact matches first and ranks nearby size/color candidates', () => {
  const items = [
    { name: 'Plate 4 x 2', colorId: '1', colorRgb: 'C91A09' },
    { name: 'Plate 2 x 4', colorId: '2', colorRgb: 'C91A40' },
    { name: 'Plate 2 x 5', colorId: '1', colorRgb: 'C91A09' },
    { name: 'Plate 2 x 6', colorId: '1', colorRgb: 'C91A09' },
    { name: 'Round plate', colorId: '1', colorRgb: 'C91A09' },
  ];
  const matches = finder.findMatches(items, { width: 2, length: 4, height: null, colorKey: 'id:1' }, colors);
  assert.deepEqual(matches.map(({ item, kind }) => [item.name, kind]), [
    ['Plate 4 x 2', 'exact'],
    ['Plate 2 x 4', 'similar'],
    ['Plate 2 x 5', 'similar'],
  ]);
});

test('orders color swatches by hue with neutral colors at the end', () => {
  const colors = finder.colorSpectrumOrder([
    { name: 'White', rgb: 'FFFFFF' },
    { name: 'Blue', rgb: '0055BF' },
    { name: 'Red', rgb: 'C91A09' },
    { name: 'Yellow', rgb: 'F2CD37' },
    { name: 'Green', rgb: '237841' },
  ]);
  assert.deepEqual(colors.map(({ name }) => name), ['Red', 'Yellow', 'Green', 'Blue', 'White']);
});

test('selects an inclusive color range regardless of handle order', () => {
  const colors = ['red', 'yellow', 'green', 'blue'];
  assert.deepEqual(finder.colorRange(colors, 1, 3), ['yellow', 'green', 'blue']);
  assert.deepEqual(finder.colorRange(colors, 3, 1), ['yellow', 'green', 'blue']);
  assert.deepEqual(finder.colorRange(colors, -2, 20), colors);
});

test('does not search until at least one dimension or a color is selected', () => {
  assert.deepEqual(finder.findMatches([{ name: 'Plate 2 x 4' }], {
    width: null, length: null, height: null, colorKey: '',
  }, colors), []);
});

test('height matching converts Rebrickable brick units into plates', () => {
  const items = [
    { name: 'Brick 1 x 1', colorId: '1', colorRgb: 'C91A09' },
    { name: 'Brick 1 x 1 x 3', colorId: '1', colorRgb: 'C91A09' },
    { name: 'Plate 1 x 1', colorId: '1', colorRgb: 'C91A09' },
  ];
  const matches = finder.findMatches(items, { width: 1, length: 1, height: 9, colorKey: '' }, colors);
  assert.deepEqual(matches.map(({ item }) => item.name), ['Brick 1 x 1 x 3']);
});

test('3D preview uses full brick-height units for named dimensions', () => {
  const cube = finder.fitBlock(1, 1, 3, 250, 130, 66);
  const wideBrick = finder.fitBlock(4, 4, 3, 250, 130, 66);
  assert.ok(Math.abs(cube.height / cube.width - 1.2) < 1e-10);
  assert.ok(Math.abs(wideBrick.height / wideBrick.width - 0.3) < 1e-10);
  assert.ok(cube.depthX > 0 && cube.depthY > 0);
  assert.ok(cube.widthY > 0);
  assert.ok(wideBrick.depthX > cube.depthX);
});

test('dimension slider starts at zero and maps its first positive step to one', () => {
  assert.equal(finder.valueToSlider(0), 0);
  assert.equal(finder.valueToSlider(1), 1);
  assert.equal(finder.valueToSlider(99), 100);
  assert.equal(finder.sliderToValue(0), 0);
  assert.equal(finder.sliderToValue(1), 1);
  assert.equal(finder.sliderToValue(100), 99);
  assert.ok(finder.valueToSlider(6) < 50);
  assert.ok(finder.sliderToValue(99) - finder.sliderToValue(98) > finder.sliderToValue(25) - finder.sliderToValue(24));
});

test('a one-stud dimension is searchable after starting at zero', () => {
  const item = { name: 'Plate 1 x 1' };
  const matches = finder.findMatches([item], {
    width: 1, length: 1, height: null, colorKey: '',
  }, colors);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].kind, 'exact');
});

test('dimension limits follow the largest dimensions available in the inventory', () => {
  const limits = finder.dimensionLimits([
    { name: 'Plate 2 x 4' },
    { name: 'Brick 1 x 1 x 3' },
    { name: 'Brick 1 x 12 x 2' },
    { name: 'Round brick' },
  ]);
  assert.deepEqual(limits, { width: 12, length: 12, height: 9 });
  assert.equal(finder.valueToSlider(12, limits.width), 100);
  assert.equal(finder.sliderToValue(100, limits.height), 9);
  assert.deepEqual(finder.dimensionLimits([]), { width: 1, length: 1, height: 1 });
  assert.deepEqual(finder.dimensionLimits([{ name: 'Plate 2 x 4' }]), { width: 4, length: 4, height: 1 });
});

test('estimated size doubles brick-volume bands after the plate-sized micro band', () => {
  assert.equal(finder.sizeBand('Plate 1 x 1'), 'micro');
  assert.equal(finder.sizeBand('Plant, Flower, Plate Round 1 x 1 with 5 Petals'), 'micro');
  assert.equal(finder.sizeBand('Tile Round 1 x 1 with Compass Print'), 'micro');
  assert.equal(finder.sizeBand('Tile Round 1 x 1 Quarter'), 'micro');
  assert.equal(finder.sizeBand("Tile Round 1 x 1 Half Circle with Reddish Brown 'W' on Gold Background Print"), 'micro');
  assert.equal(finder.sizeBand('Tile Round 1 x 1 Half Circle'), 'micro');
  assert.equal(finder.sizeBand('Tile Round 1 x 1'), 'micro');
  assert.equal(finder.sizeBand('Plate 1 x 2'), 'tiny');
  assert.equal(finder.sizeBand('Brick 1 x 1'), 'small');
  assert.equal(finder.sizeBand('Plate 2 x 4'), 'medium');
  assert.equal(finder.sizeBand('Plate 4 x 4'), 'large');
  assert.equal(finder.sizeBand('Brick 2 x 4 x 1'), 'big');
  assert.equal(finder.sizeBand('Brick 4 x 8 x 2'), 'huge');
  assert.equal(finder.sizeBand('Round brick'), null);
});

test('classifies surface, shape, orientation, connection, and mold details from names', () => {
  assert.deepEqual(finder.classifyPartName('Plate Special 1 x 2 with 1 Stud'), {
    surface: 'partial', geometry: 'block', features: [],
  });
  assert.deepEqual(finder.classifyPartName('Plate Special 1 x 2 with 1 Stud on Side'), {
    surface: 'studs', geometry: 'block', features: ['snot'],
  });
  assert.deepEqual(finder.classifyPartName('Tile Round 2 x 2'), {
    surface: 'smooth', geometry: 'round', features: [],
  });
  assert.deepEqual(finder.classifyPartName('Panel 1 x 4 x 2'), {
    surface: 'other', geometry: 'panel', features: [],
  });
  assert.deepEqual(finder.classifyPartName('Brick Technic 1 x 2 with Hole, Inverted, Hollow Stud'), {
    surface: 'studs', geometry: 'block', features: ['inverted', 'technic', 'hollow-stud'],
  });
  assert.deepEqual(finder.classifyPartName('Bracket 1 x 2 with 1 x 2 Vertical Studs'), {
    surface: 'other', geometry: 'bracket', features: ['snot'],
  });
  assert.deepEqual(finder.classifyPartName('Technic Pin'), {
    surface: 'other', geometry: 'other', features: ['technic'],
  });
});

test('applies selected name facets and matches dimensions regardless of orientation', () => {
  const items = [
    { name: 'Plate 2 x 4 with Groove' },
    { name: 'Tile 2 x 4' },
    { name: 'Plate 4 x 2 with Groove' },
  ];
  const facetMatches = finder.findMatches(items, {
    width: null, length: null, height: null, colorKey: '', surface: 'studs',
    geometry: 'block', features: ['groove'],
  }, colors);
  assert.deepEqual(facetMatches.map(({ item }) => item.name), ['Plate 2 x 4 with Groove', 'Plate 4 x 2 with Groove']);
  const orientedMatches = finder.findMatches(items, {
    width: 2, length: 4, height: null, colorKey: '',
  }, colors);
  assert.deepEqual(orientedMatches.map(({ item }) => item.name), ['Plate 2 x 4 with Groove', 'Plate 4 x 2 with Groove', 'Tile 2 x 4']);
  const otherMatches = finder.findMatches([{ name: 'Technic Pin' }, { name: 'Plate 1 x 1' }], {
    width: null, length: null, height: null, colorKey: '', surface: 'other', geometry: 'other', features: [],
  }, colors);
  assert.deepEqual(otherMatches.map(({ item }) => item.name), ['Technic Pin']);
});

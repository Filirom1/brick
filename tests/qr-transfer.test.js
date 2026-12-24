const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const transfer = require('../qr-transfer.js');
const qrcode = require('../vendor/qrcode.js');
const jsQR = require('../vendor/jsQR.min.js');

const state = {
  setId: '10333-1',
  setName: 'The Eye of Sauron',
  activeBag: 'all',
  bags: [{ id: 'bag-a', name: 'Main bag' }, { id: 'bag-b', name: 'Blue bag' }],
  inventory: [
    { id: '3001', colorId: '1', color: 'Blue', colorRgb: '0055BF', quantity: 5, bagId: 'bag-a' },
    { id: '3001', colorId: '1', color: 'Blue', colorRgb: '0055BF', quantity: 2, bagId: 'bag-b' },
    { id: '2412b', colorId: '', color: '', colorRgb: '', quantity: 1, bagId: '' },
  ],
};

test('QR transfer round-trips set, colors, quantities, bag names, and assignments', async () => {
  const encoded = await transfer.encode(state);
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.setName, state.setName);
  assert.deepEqual(decoded.bags.map(({ name }) => name), state.bags.map(({ name }) => name));
  assert.deepEqual(decoded.inventory.map(({ id, colorId, quantity, color, colorRgb, bagId }) => ({
    id, colorId, quantity, color, colorRgb, bagName: decoded.bags.find((bag) => bag.id === bagId)?.name || '',
  })), [
    { id: '3001', colorId: '1', quantity: 5, color: 'Blue', colorRgb: '0055BF', bagName: 'Main bag' },
    { id: '3001', colorId: '1', quantity: 2, color: 'Blue', colorRgb: '0055BF', bagName: 'Blue bag' },
    { id: '2412b', colorId: '', quantity: 1, color: '', colorRgb: '', bagName: '' },
  ]);
});

test('Base45 preserves binary data and rejects malformed QR text', async () => {
  const sample = Uint8Array.from({ length: 256 }, (_, index) => index);
  assert.deepEqual(transfer.base45Decode(transfer.base45Encode(sample)), sample);
  assert.throws(() => transfer.base45Decode('0'), /incomplete/);
  await assert.rejects(transfer.decode('not a Brick QR'), /not a Brick inventory transfer/);
});

test('QR URL fragment imports without sending the payload to the site server', async () => {
  const encoded = await transfer.encode(state);
  const url = `https://filirom1.github.io/brick/#qr=${encoded.urlPayload}`;
  assert.equal(transfer.urlPayloadFromHash(new URL(url).hash), encoded.urlPayload);
  const decoded = await transfer.decode(url);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.inventory.length, state.inventory.length);
});

test('previous Brick QR payloads remain importable', async () => {
  const compressed = zlib.deflateSync(transfer.serialize(state));
  const legacy = `BRICKQR1:${transfer.base45Encode(compressed)}`;
  const decoded = await transfer.decode(legacy);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.inventory.length, state.inventory.length);
});

test('numeric part ID zero round-trips with no bags', async () => {
  const encoded = await transfer.encode({
    setId: 'test',
    setName: '',
    bags: [],
    inventory: [{ id: '0', colorId: '', color: '', colorRgb: '', quantity: 1, bagId: '' }],
  });
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.inventory[0].id, '0');
  assert.equal(decoded.inventory[0].quantity, 1);
});

test('generated QR scans back into the same Brick transfer', async () => {
  const encoded = await transfer.encode(state);
  const qr = qrcode(0, 'M');
  const prefix = 'https://filirom1.github.io/brick/#qr=';
  qr.addData(prefix, 'Byte');
  qr.addData(encoded.urlPayload, 'Alphanumeric');
  qr.make();
  const quiet = 4, scale = 6, size = qr.getModuleCount() + quiet * 2, width = size * scale;
  const pixels = new Uint8ClampedArray(width * width * 4);
  pixels.fill(255);
  for (let row = 0; row < qr.getModuleCount(); row++) {
    for (let column = 0; column < qr.getModuleCount(); column++) {
      if (!qr.isDark(row, column)) continue;
      for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) {
        const offset = (((row + quiet) * scale + y) * width + (column + quiet) * scale + x) * 4;
        pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 0;
        pixels[offset + 3] = 255;
      }
    }
  }
  const scanned = jsQR(pixels, width, width, { inversionAttempts: 'dontInvert' });
  assert.equal(scanned?.data, prefix + encoded.urlPayload);
  const decoded = await transfer.decode(scanned.data);
  assert.deepEqual(decoded.bags.map(({ name }) => name), state.bags.map(({ name }) => name));
});

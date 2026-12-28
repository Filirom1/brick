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
    { id: '6336535', elementIds: ['6336535', '6254106'], colorId: '1', color: 'Blue', colorRgb: '0055BF', quantity: 5, bagId: 'bag-a' },
    { id: '6336535', elementIds: ['6336535', '6254106'], colorId: '1', color: 'Blue', colorRgb: '0055BF', quantity: 2, bagId: 'bag-b' },
    { id: '6284585', colorId: '', color: '', colorRgb: '', quantity: 1, bagId: '' },
  ],
};

function writeVarint(output, value) {
  let remaining = BigInt(value);
  while (remaining >= 128n) {
    output.push(Number(remaining & 127n) | 128);
    remaining >>= 7n;
  }
  output.push(Number(remaining));
}

function writeString(output, value) {
  const bytes = Buffer.from(value);
  writeVarint(output, bytes.length);
  output.push(...bytes);
}

function legacyPayload() {
  const bytes = [66, 82, 81, 1];
  writeString(bytes, '10333-1');
  writeString(bytes, 'Legacy set');
  writeVarint(bytes, 1);
  writeString(bytes, 'Legacy bag');
  writeVarint(bytes, 1);
  writeVarint(bytes, 3001);
  writeVarint(bytes, 0);
  writeVarint(bytes, 1);
  writeString(bytes, '5');
  writeString(bytes, 'Red');
  writeString(bytes, 'C91A09');
  writeVarint(bytes, 1);
  writeVarint(bytes, 1);
  writeVarint(bytes, 1);
  writeVarint(bytes, 2);
  return zlib.deflateSync(Buffer.from(bytes));
}

test('QR is a complete bag-by-bag Element ID and quantity export/import', async () => {
  const encoded = await transfer.encode(state);
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.setName, state.setName);
  assert.deepEqual(decoded.inventory.find(({ id }) => id === '6336535').elementIds, ['6336535', '6254106']);
  assert.deepEqual(decoded.bags.map(({ name }) => name), state.bags.map(({ name }) => name));
  assert.deepEqual(decoded.inventory.map(({ id, colorId, quantity, color, colorRgb, bagId }) => ({
    id, colorId, quantity, color, colorRgb, bagName: decoded.bags.find((bag) => bag.id === bagId)?.name || '',
  })), [
    { id: '6284585', colorId: '', quantity: 1, color: '', colorRgb: '', bagName: '' },
    { id: '6336535', colorId: '1', quantity: 5, color: 'Blue', colorRgb: '0055BF', bagName: 'Main bag' },
    { id: '6336535', colorId: '1', quantity: 2, color: 'Blue', colorRgb: '0055BF', bagName: 'Blue bag' },
  ]);
  assert.deepEqual(decoded.bags.map((bag) => ({
    bag: bag.name,
    parts: decoded.inventory.filter((item) => item.bagId === bag.id).map(({ id, quantity }) => ({ elementId: id, quantity })),
  })), [
    { bag: 'Main bag', parts: [{ elementId: '6336535', quantity: 5 }] },
    { bag: 'Blue bag', parts: [{ elementId: '6336535', quantity: 2 }] },
  ]);
});

test('QR round-trips part numbers marked with P', async () => {
  const encoded = await transfer.encode({
    setId: '10333-1',
    bags: [],
    inventory: [{ id: 'P5483a', colorId: '1103', color: 'Pearl Titanium', quantity: 1, bagId: '' }],
  });
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.inventory[0].id, 'P5483a');
  assert.equal(decoded.inventory[0].quantity, 1);
});

test('QR imports infer part images from available numeric Element IDs', async () => {
  const encoded = await transfer.encode({
    setId: '10333-1',
    bags: [],
    inventory: [{
      id: '6548257',
      elementIds: ['6548257', '300401', '7123456'],
      image: 'https://cdn.rebrickable.com/media/parts/elements/300401.jpg',
      colorId: '15',
      color: 'White',
      quantity: 3,
      bagId: '',
    }],
  });
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.inventory[0].image, 'https://cdn.rebrickable.com/media/parts/elements/300401.jpg');
});

test('QR preserves Rebrickable part-photo URLs for parts without Element IDs', async () => {
  const image = 'https://cdn.rebrickable.com/media/parts/photos/148/5483d-148-5ddeaeb7-2277-478d-a36d-e1763c7357b2.jpg';
  const encoded = await transfer.encode({
    setId: '10333-1',
    bags: [],
    inventory: [{
      id: 'P5483d',
      name: 'Helmet Orc with Curved Cheek Guards',
      image,
      colorId: '1103',
      color: 'Pearl Titanium',
      quantity: 3,
      bagId: '',
    }],
  });
  const decoded = await transfer.decode(encoded.text);
  assert.equal(decoded.inventory[0].image, image);
});

test('Base43 and Base45 preserve binary data and reject unsupported QR versions', async () => {
  const sample = Uint8Array.from({ length: 256 }, (_, index) => index);
  assert.deepEqual(transfer.base43Decode(transfer.base43Encode(sample)), sample);
  assert.deepEqual(transfer.base45Decode(transfer.base45Encode(sample)), sample);
  assert.throws(() => transfer.base43Decode('0'), /incomplete/);
  assert.throws(() => transfer.base45Decode('0'), /incomplete/);
  await assert.rejects(transfer.decode('not a Brick QR'), /not a Brick inventory transfer/);
  await assert.rejects(transfer.decode('BRICKQR1:0'), /incomplete/);
  await assert.rejects(transfer.decode('BRICKQR2:0'), /incomplete/);
  await assert.rejects(transfer.decode('BRICKQR3:legacy-payload'), /not a Brick inventory transfer/);
  await assert.rejects(transfer.decode('BRICKQR4:legacy-payload'), /not a Brick inventory transfer/);
  await assert.rejects(transfer.decode('BRICKQR5:legacy-payload'));
  await assert.rejects(transfer.decode('BRICKQR6:legacy-payload'));
  await assert.rejects(transfer.decode('BRICKQR7:legacy-payload'));
});

test('legacy QR exports remain importable from text and links', async () => {
  const compressed = legacyPayload();
  const base45Qr = `BRICKQR1:${transfer.base45Encode(compressed)}`;
  const base43Payload = transfer.base43Encode(compressed);
  const decodedBase45 = await transfer.decode(base45Qr);
  const decodedBase43 = await transfer.decode(`BRICKQR2:${base43Payload}`);
  const decodedLink = await transfer.decode(`https://filirom1.github.io/brick/#qr=${base43Payload}`);
  for (const decoded of [decodedBase45, decodedBase43, decodedLink]) {
    assert.equal(decoded.setId, '10333-1');
    assert.equal(decoded.setName, 'Legacy set');
    assert.deepEqual(decoded.bags.map(({ name }) => name), ['Legacy bag']);
    assert.deepEqual(decoded.inventory.map(({ id, color, quantity, bagId }) => ({
      id, color, quantity, bagId,
    })), [{ id: '3001', color: 'Red', quantity: 2, bagId: 'qr-bag-1' }]);
  }
});

test('QR URL fragment imports without sending the payload to the site server', async () => {
  const encoded = await transfer.encode(state);
  const url = `https://filirom1.github.io/brick/#qr=${encoded.urlPayload}`;
  assert.equal(transfer.urlPayloadFromHash(new URL(url).hash), encoded.urlPayload);
  const decoded = await transfer.decode(url);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.inventory.length, state.inventory.length);
});

test('split QR URLs reassemble payload fragments in any order', async () => {
  const encoded = await transfer.encode(state);
  const fragments = transfer.splitPayload(encoded.urlPayload, 12);
  assert.ok(fragments.length > 1);
  const parsed = fragments.map((fragment) => transfer.fragmentFromText(
    `https://filirom1.github.io/brick/#qrpart=${fragment.id}$${fragment.index}$${fragment.total}$${fragment.payload}`,
  ));
  const payload = transfer.assembleFragments(parsed.reverse());
  const decoded = await transfer.decode(`BRICKQR6:${payload}`);
  assert.equal(decoded.setId, state.setId);
  assert.equal(decoded.inventory.length, state.inventory.length);
  assert.deepEqual(decoded.bags.map((bag) => ({
    bag: bag.name,
    parts: decoded.inventory.filter((item) => item.bagId === bag.id).map(({ id, quantity }) => ({ elementId: id, quantity })),
  })), [
    { bag: 'Main bag', parts: [{ elementId: '6336535', quantity: 5 }] },
    { bag: 'Blue bag', parts: [{ elementId: '6336535', quantity: 2 }] },
  ]);
});

test('split QR transfers reject missing or mixed parts', () => {
  const fragments = transfer.splitPayload('ABCDEFGHIJKL', 4);
  assert.throws(() => transfer.assembleFragments(fragments.slice(1)), /parts belong|missing/);
  assert.throws(() => transfer.assembleFragments(fragments.map((fragment, index) => ({
    ...fragment,
    id: index ? 'OTHER' : fragment.id,
  }))), /do not belong/);
});

test('one QR per bag reassembles the complete inventory and bag list', async () => {
  const inventory = [
    { ...state.inventory[0], bagId: 'bag-a' },
    { ...state.inventory[1], bagId: 'bag-b' },
    { ...state.inventory[2], bagId: '' },
  ];
  const source = { ...state, bags: [...state.bags, { id: 'bag-empty', name: 'Empty bag' }], inventory };
  const encoded = await transfer.encodeBagTransfers(source);
  assert.deepEqual(encoded.parts.map(({ bagName, entryCount }) => ({ bagName, entryCount })), [
    { bagName: 'Unsorted', entryCount: 1 },
    { bagName: 'Main bag', entryCount: 1 },
    { bagName: 'Blue bag', entryCount: 1 },
    { bagName: 'Empty bag', entryCount: 0 },
  ]);
  const scanned = encoded.parts.map((part) => transfer.bagPartFromText(
    `https://filirom1.github.io/brick/#qrbag=${part.id}$${part.index}$${part.total}$${part.payload}`,
  )).reverse();
  const decoded = await transfer.decodeBagTransfers(scanned);
  assert.equal(decoded.setId, source.setId);
  assert.deepEqual(decoded.bags.map(({ name }) => name), source.bags.map(({ name }) => name));
  assert.deepEqual(decoded.inventory.map(({ id, colorId, quantity, bagId }) => ({
    id, colorId, quantity, bagName: decoded.bags.find((bag) => bag.id === bagId)?.name || '',
  })), [
    { id: '6284585', colorId: '', quantity: 1, bagName: '' },
    { id: '6336535', colorId: '1', quantity: 5, bagName: 'Main bag' },
    { id: '6336535', colorId: '1', quantity: 2, bagName: 'Blue bag' },
  ]);
  for (const part of encoded.parts) {
    let fits = false;
    for (const level of ['M', 'L']) {
      try {
        const qr = qrcode(0, level);
        qr.addData(`https://filirom1.github.io/brick/#qrbag=${part.id}$${part.index}$${part.total}$`, 'Byte');
        qr.addData(part.payload, 'Alphanumeric');
        qr.make();
        fits = true;
        break;
      } catch (error) {
        if (!String(error).startsWith('code length overflow')) throw error;
      }
    }
    assert.ok(fits, `bag QR ${part.index} fits one QR code`);
  }
});

test('QR exports omit spares from whole-set and bag transfers', async () => {
  const spare = { ...state.inventory[0], id: '9999999', quantity: 4, isSpare: true, bagId: 'bag-a' };
  const source = { ...state, inventory: [...state.inventory, spare] };
  const transferData = await transfer.encode(source);
  const decoded = await transfer.decode(transferData.text);
  assert.equal(decoded.inventory.length, state.inventory.length);
  assert.equal(decoded.inventory.some((item) => item.id === spare.id), false);
  const spareOnly = await transfer.decode((await transfer.encode({ ...source, inventory: [spare] })).text);
  assert.equal(spareOnly.inventory.length, 0);

  const bagTransfer = await transfer.encodeBagTransfers(source);
  assert.equal(bagTransfer.parts.reduce((sum, part) => sum + part.entryCount, 0), state.inventory.length);
});

test('all ID and entry encodings preserve bag assignments, colors, and quantities', () => {
  for (const idEncoding of ['delta', 'prefix', 'elias-fano']) {
    for (const entryEncoding of ['varint', 'bitpack']) {
      const decoded = transfer.deserialize(transfer.serialize(state, idEncoding, entryEncoding));
      const entries = (items, bags) => items.map(({ id, colorId, quantity, bagId }) => ({
        id,
        colorId,
        quantity,
        bagName: bags.find((bag) => bag.id === bagId)?.name || '',
      })).sort((a, b) => a.id.localeCompare(b.id) || a.bagName.localeCompare(b.bagName));
      assert.deepEqual(entries(decoded.inventory, decoded.bags), entries(state.inventory, state.bags), `${idEncoding}/${entryEncoding}`);
    }
  }
});

test('bit-packed inventory metadata reduces the uncompressed entry stream', () => {
  const common = { setId: 'test', setName: '', bags: [], inventory: Array.from({ length: 256 }, (_, index) => ({
    id: String(6000000 + index),
    colorId: String(index % 4),
    color: ['Black', 'Blue', 'Red', 'White'][index % 4],
    colorRgb: ['05131D', '0055BF', 'C91A09', 'FFFFFF'][index % 4],
    quantity: 1,
    bagId: '',
  })) };
  assert.ok(
    transfer.serialize(common, 'delta', 'bitpack').length < transfer.serialize(common, 'delta', 'varint').length,
    'bit-packing should use fewer raw bytes for color and bag indexes',
  );
});

test('numeric Element ID zero round-trips with no bags', async () => {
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

test('a 1,027-entry inventory with repeated Element ID prefixes fits a printable QR', async () => {
  const inventory = Array.from({ length: 1027 }, (_, index) => ({
    id: String(6000000 + index * 3),
    colorId: String(index % 4),
    color: ['Black', 'Blue', 'Red', 'White'][index % 4],
    colorRgb: ['05131D', '0055BF', 'C91A09', 'FFFFFF'][index % 4],
    quantity: 1,
    bagId: '',
  }));

  const encoded = await transfer.encode({ setId: 'test', setName: '', bags: [], inventory });
  const decoded = await transfer.decode(encoded.text);
  assert.deepEqual(decoded.inventory.map(({ id, colorId }) => ({ id, colorId })), inventory.map(({ id, colorId }) => ({ id, colorId })));
  const candidateSizes = await Promise.all(['delta', 'prefix', 'elias-fano'].flatMap((idEncoding) =>
    ['varint', 'bitpack'].map(async (entryEncoding) => {
      const stream = new Blob([transfer.serialize({ setId: 'test', setName: '', bags: [], inventory }, idEncoding, entryEncoding)])
        .stream().pipeThrough(new CompressionStream('deflate'));
      const reader = stream.getReader();
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
      }
      return size;
    }),
  ));
  assert.equal(encoded.compressedBytes, Math.min(...candidateSizes), 'encoder chooses the smallest compressed combination');

  let qr = null;
  for (const level of ['M', 'L']) {
    try {
      const candidate = qrcode(0, level);
      candidate.addData('https://filirom1.github.io/brick/#qr=', 'Byte');
      candidate.addData(encoded.urlPayload, 'Alphanumeric');
      candidate.make();
      qr = candidate;
      break;
    } catch (error) {
      if (!String(error).startsWith('code length overflow')) throw error;
    }
  }
  assert.ok(qr, 'transfer fits in a QR code');
  const version = (qr.getModuleCount() - 17) / 4;
  const printSize = transfer.printSizeMm(version);
  const moduleSizeMm = printSize / (qr.getModuleCount() + 8);
  assert.ok(moduleSizeMm >= 0.8, `printed QR modules are ${moduleSizeMm.toFixed(2)} mm`);
  assert.ok(printSize < 160, 'QR print size adapts to the QR version');
});

test('default QR fragments use the largest safe payload size', () => {
  const fragments = transfer.splitPayload('A'.repeat(6000));
  assert.equal(fragments.length, 2);
  for (const fragment of fragments) {
    const qr = qrcode(0, 'L');
    qr.addData(`https://filirom1.github.io/brick/#qrpart=${fragment.id}$${fragment.index}$${fragment.total}$`, 'Byte');
    qr.addData(fragment.payload, 'Alphanumeric');
    qr.make();
  }
});

test('printed QR size uses larger modules and scales with QR version', () => {
  assert.equal(transfer.printSizeMm(1), 40);
  assert.equal(transfer.printSizeMm(40), 148);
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

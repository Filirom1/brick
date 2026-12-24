(function (root) {
  const LEGACY_PREFIX = 'BRICKQR1:';
  const PREFIX = 'BRICKQR2:';
  const MAGIC = [66, 82, 81, 1];
  const BASE45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const BASE43 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder('utf-8', { fatal: true });
  const MAX_DECOMPRESSED_BYTES = 8 * 1024 * 1024;
  const MAX_ITEMS = 100000;
  const MAX_BAGS = 255;

  function fail(message) { throw new Error(message); }
  function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function isCanonicalNumber(value) { return /^(0|[1-9]\d*)$/.test(value); }
  function comparePartIds(a, b) {
    const aNumeric = isCanonicalNumber(a), bNumeric = isCanonicalNumber(b);
    if (aNumeric && bNumeric) {
      const left = BigInt(a), right = BigInt(b);
      return left < right ? -1 : left > right ? 1 : 0;
    }
    if (aNumeric !== bNumeric) return aNumeric ? -1 : 1;
    return compareText(a, b);
  }
  function writeVarint(output, value) {
    let remaining = BigInt(value);
    if (remaining < 0n) fail('QR data contains a negative integer.');
    if (remaining >= 1n << 70n) fail('The QR payload contains an integer that is too large.');
    while (remaining >= 128n) {
      output.push(Number(remaining & 127n) | 128);
      remaining >>= 7n;
    }
    output.push(Number(remaining));
  }
  function writeString(output, value, maxBytes = 100000) {
    const bytes = textEncoder.encode(String(value));
    if (bytes.length > maxBytes) fail('The QR payload contains text that is too long.');
    writeVarint(output, bytes.length);
    for (const byte of bytes) output.push(byte);
  }
  function readVarint(bytes, cursor) {
    let value = 0n, shift = 0n;
    for (let count = 0; count < 10; count++) {
      if (cursor.offset >= bytes.length) fail('The QR payload ended unexpectedly.');
      const byte = bytes[cursor.offset++];
      value |= BigInt(byte & 127) << shift;
      if (!(byte & 128)) return value;
      shift += 7n;
    }
    fail('The QR payload contains an invalid integer.');
  }
  function readNumber(bytes, cursor, max = Number.MAX_SAFE_INTEGER) {
    const value = readVarint(bytes, cursor);
    if (value > BigInt(max)) fail('The QR payload contains an out-of-range value.');
    return Number(value);
  }
  function readString(bytes, cursor, maxBytes = 100000) {
    const length = readNumber(bytes, cursor, maxBytes);
    if (cursor.offset + length > bytes.length) fail('The QR payload ended unexpectedly.');
    const value = textDecoder.decode(bytes.subarray(cursor.offset, cursor.offset + length));
    cursor.offset += length;
    return value;
  }
  function base45Encode(bytes) {
    let result = '';
    for (let index = 0; index < bytes.length; index += 2) {
      if (index + 1 < bytes.length) {
        let value = bytes[index] * 256 + bytes[index + 1];
        const first = value % 45; value = Math.floor(value / 45);
        const second = value % 45; value = Math.floor(value / 45);
        result += BASE45[first] + BASE45[second] + BASE45[value];
      } else {
        const first = bytes[index] % 45;
        const second = Math.floor(bytes[index] / 45);
        result += BASE45[first] + BASE45[second];
      }
    }
    return result;
  }
  function base45Decode(value) {
    const lookup = new Map([...BASE45].map((character, index) => [character, index]));
    const output = [];
    for (let index = 0; index < value.length;) {
      const remaining = value.length - index;
      if (remaining === 1) fail('The QR text is incomplete.');
      const first = lookup.get(value[index++]), second = lookup.get(value[index++]);
      if (first === undefined || second === undefined) fail('The QR text contains invalid characters.');
      if (remaining >= 3) {
        const third = lookup.get(value[index++]);
        if (third === undefined) fail('The QR text contains invalid characters.');
        const decoded = first + second * 45 + third * 2025;
        if (decoded > 65535) fail('The QR text contains an invalid byte pair.');
        output.push(decoded >> 8, decoded & 255);
      } else {
        const decoded = first + second * 45;
        if (decoded > 255) fail('The QR text contains an invalid final byte.');
        output.push(decoded);
      }
    }
    return new Uint8Array(output);
  }
  function base43Encode(bytes) {
    let result = '';
    for (let index = 0; index < bytes.length; index += 2) {
      if (index + 1 < bytes.length) {
        let value = bytes[index] * 256 + bytes[index + 1];
        const first = value % 43; value = Math.floor(value / 43);
        const second = value % 43; value = Math.floor(value / 43);
        result += BASE43[first] + BASE43[second] + BASE43[value];
      } else {
        const first = bytes[index] % 43;
        const second = Math.floor(bytes[index] / 43);
        result += BASE43[first] + BASE43[second];
      }
    }
    return result;
  }
  function base43Decode(value) {
    const lookup = new Map([...BASE43].map((character, index) => [character, index]));
    const output = [];
    for (let index = 0; index < value.length;) {
      const remaining = value.length - index;
      if (remaining === 1) fail('The QR link payload is incomplete.');
      const first = lookup.get(value[index++]), second = lookup.get(value[index++]);
      if (first === undefined || second === undefined) fail('The QR link payload contains invalid characters.');
      if (remaining >= 3) {
        const third = lookup.get(value[index++]);
        if (third === undefined) fail('The QR link payload contains invalid characters.');
        const decoded = first + second * 43 + third * 1849;
        if (decoded > 65535) fail('The QR link payload contains an invalid byte pair.');
        output.push(decoded >> 8, decoded & 255);
      } else {
        const decoded = first + second * 43;
        if (decoded > 255) fail('The QR link payload contains an invalid final byte.');
        output.push(decoded);
      }
    }
    return new Uint8Array(output);
  }
  function urlPayloadFromHash(hash) {
    const match = String(hash).match(/^#qr=([0-9A-Z$*+./:-]+)$/);
    return match?.[1] || '';
  }
  async function transform(bytes, StreamType, maxBytes = Infinity) {
    if (typeof StreamType !== 'function') fail('This browser does not support QR compression.');
    const stream = new Blob([bytes]).stream().pipeThrough(new StreamType('deflate'));
    const reader = stream.getReader(), chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) {
        await reader.cancel();
        fail('The QR payload is too large.');
      }
      chunks.push(value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
    return result;
  }
  function serialize(state) {
    if (!Array.isArray(state.inventory) || !state.inventory.length) fail('There are no parts to include in the QR code.');
    if (state.inventory.length > MAX_ITEMS) fail('The QR transfer supports up to 100,000 part entries.');
    if (!Array.isArray(state.bags) || state.bags.length > MAX_BAGS) fail('The QR transfer supports up to 255 bags.');

    const bagIndex = new Map(state.bags.map((bag, index) => [bag.id, index + 1]));
    const colorInfo = new Map();
    const itemGroups = new Map();
    for (const item of state.inventory) {
      const id = String(item.id ?? '').trim();
      const colorId = String(item.colorId ?? '');
      const quantity = Number(item.quantity);
      if (!id || !Number.isSafeInteger(quantity) || quantity < 1) fail('The inventory contains an invalid part or quantity.');
      const itemBagId = item.bagId || '';
      const itemBagIndex = itemBagId ? bagIndex.get(itemBagId) : 0;
      if (itemBagId && !itemBagIndex) fail('A part is assigned to a bag that no longer exists.');
      if (!colorInfo.has(colorId)) colorInfo.set(colorId, { id: colorId, name: String(item.color || ''), rgb: String(item.colorRgb || '').replace(/^#/, '') });
      else {
        const color = colorInfo.get(colorId);
        if (!color.name && item.color) color.name = String(item.color);
        if (!color.rgb && item.colorRgb) color.rgb = String(item.colorRgb).replace(/^#/, '');
      }
      if (!itemGroups.has(id)) itemGroups.set(id, []);
      itemGroups.get(id).push({ colorId, quantity, bagIndex: itemBagIndex });
    }

    const partIds = [...itemGroups.keys()].sort(comparePartIds);
    const numericPartIds = partIds.filter(isCanonicalNumber);
    const textPartIds = partIds.filter((id) => !isCanonicalNumber(id));
    const colors = [...colorInfo.values()].sort((a, b) => compareText(a.id, b.id));
    if (colors.length > 4096) fail('The QR transfer supports up to 4,096 colors.');
    const colorIndex = new Map(colors.map((color, index) => [color.id, index]));
    const output = [...MAGIC];

    writeString(output, state.setId || '', 256);
    writeString(output, state.setName || '', 1024);
    writeVarint(output, state.bags.length);
    for (const bag of state.bags) writeString(output, bag.name || '', 1024);

    writeVarint(output, numericPartIds.length);
    let previousPartId = 0n;
    for (const id of numericPartIds) {
      const value = BigInt(id);
      writeVarint(output, value - previousPartId);
      previousPartId = value;
    }
    writeVarint(output, textPartIds.length);
    for (const id of textPartIds) writeString(output, id, 256);

    writeVarint(output, colors.length);
    for (const color of colors) {
      writeString(output, color.id, 256);
      writeString(output, color.name, 1024);
      writeString(output, color.rgb, 16);
    }
    writeVarint(output, state.inventory.length);
    const bagStride = state.bags.length + 1;
    for (const id of partIds) {
      const rows = itemGroups.get(id).sort((a, b) => colorIndex.get(a.colorId) - colorIndex.get(b.colorId) || a.bagIndex - b.bagIndex || a.quantity - b.quantity);
      writeVarint(output, rows.length);
      for (const row of rows) {
        writeVarint(output, colorIndex.get(row.colorId) * bagStride + row.bagIndex);
        writeVarint(output, row.quantity);
      }
    }
    return new Uint8Array(output);
  }
  function deserialize(bytes) {
    const cursor = { offset: 0 };
    if (bytes.length < MAGIC.length || MAGIC.some((byte, index) => bytes[index] !== byte)) fail('This is not a Brick QR transfer.');
    cursor.offset = MAGIC.length;
    const setId = readString(bytes, cursor, 256);
    const setName = readString(bytes, cursor, 1024);
    const bagCount = readNumber(bytes, cursor, MAX_BAGS);
    const bags = [];
    for (let index = 0; index < bagCount; index++) bags.push({ id: `qr-bag-${index + 1}`, name: readString(bytes, cursor, 1024) });

    const numericCount = readNumber(bytes, cursor, MAX_ITEMS);
    const partIds = [];
    let partId = 0n;
    for (let index = 0; index < numericCount; index++) {
      const delta = readVarint(bytes, cursor);
      if (!delta && index > 0) fail('The QR payload has an invalid part identifier.');
      partId += delta;
      partIds.push(partId.toString());
    }
    const textCount = readNumber(bytes, cursor, MAX_ITEMS - numericCount);
    for (let index = 0; index < textCount; index++) {
      const id = readString(bytes, cursor, 256);
      if (!id || isCanonicalNumber(id)) fail('The QR payload has an invalid part identifier.');
      partIds.push(id);
    }
    for (let index = 1; index < partIds.length; index++) {
      if (comparePartIds(partIds[index - 1], partIds[index]) >= 0) fail('The QR part identifiers are not ordered correctly.');
    }

    const colorCount = readNumber(bytes, cursor, 4096);
    if (!colorCount) fail('The QR payload has no color dictionary.');
    const colors = [];
    for (let index = 0; index < colorCount; index++) {
      colors.push({ id: readString(bytes, cursor, 256), name: readString(bytes, cursor, 1024), rgb: readString(bytes, cursor, 16) });
      if (index && compareText(colors[index - 1].id, colors[index].id) >= 0) fail('The QR color identifiers are not ordered correctly.');
    }
    const entryCount = readNumber(bytes, cursor, MAX_ITEMS);
    if (!entryCount || !partIds.length) fail('The QR payload contains no parts.');
    const bagStride = bagCount + 1, inventory = [];
    for (const id of partIds) {
      const groupLength = readNumber(bytes, cursor, entryCount);
      for (let row = 0; row < groupLength; row++) {
        const packed = readNumber(bytes, cursor);
        const colorIndex = Math.floor(packed / bagStride), assignedBag = packed % bagStride;
        const quantity = readNumber(bytes, cursor);
        if (colorIndex >= colors.length || quantity < 1) fail('The QR payload contains an invalid part entry.');
        const color = colors[colorIndex];
        const bagId = assignedBag ? bags[assignedBag - 1]?.id : '';
        if (assignedBag && !bagId) fail('The QR payload refers to an unknown bag.');
        const item = { id, name: `Part ${id}`, quantity, image: '', color: color.name, colorId: color.id, colorRgb: color.rgb, bagId };
        item.key = `${id}::${color.id}@${bagId}`;
        inventory.push(item);
        if (inventory.length > entryCount) fail('The QR payload contains too many part entries.');
      }
    }
    if (inventory.length !== entryCount || cursor.offset !== bytes.length) fail('The QR payload is incomplete or contains extra data.');
    return { setId, setName, inventory, bags, activeBag: 'all' };
  }
  async function encode(state) {
    const bytes = serialize(state);
    const compressed = await transform(bytes, root.CompressionStream);
    const urlPayload = base43Encode(compressed);
    return { text: PREFIX + urlPayload, urlPayload, compressedBytes: compressed.length, rawBytes: bytes.length };
  }
  async function decode(text) {
    if (typeof text !== 'string') fail('This QR code is not a Brick inventory transfer.');
    let payload = text, encoding = '';
    if (/^https?:\/\//i.test(payload)) {
      let url;
      try { url = new URL(payload); }
      catch { fail('The QR link is not a valid URL.'); }
      const urlPayload = urlPayloadFromHash(url.hash);
      if (!urlPayload) fail('This URL does not contain a Brick QR transfer.');
      payload = PREFIX + urlPayload;
    }
    let compressed;
    if (payload.startsWith(LEGACY_PREFIX)) {
      encoding = 'base45';
      payload = payload.slice(LEGACY_PREFIX.length);
    } else if (payload.startsWith(PREFIX)) {
      encoding = 'base43';
      payload = payload.slice(PREFIX.length);
    } else {
      fail('This QR code is not a Brick inventory transfer.');
    }
    compressed = encoding === 'base45' ? base45Decode(payload) : base43Decode(payload);
    const bytes = await transform(compressed, root.DecompressionStream, MAX_DECOMPRESSED_BYTES);
    return deserialize(bytes);
  }

  const api = { encode, decode, serialize, deserialize, base45Encode, base45Decode, base43Encode, base43Decode, urlPayloadFromHash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickQRTransfer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

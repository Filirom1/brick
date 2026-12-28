(function (root) {
  const PREFIX = 'BRICKQR7:';
  const MAGIC = [66, 82, 81, 7];
  const PREVIOUS_MAGIC = [66, 82, 81, 6];
  const LEGACY_MAGIC = [66, 82, 81, 5];
  const PHOTO_CDN = 'https://cdn.rebrickable.com';
  const BASE45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  const BASE43 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:';
  const textEncoder = new TextEncoder();
  const textDecoder = new TextDecoder('utf-8', { fatal: true });
  const MAX_DECOMPRESSED_BYTES = 8 * 1024 * 1024;
  const MAX_ITEMS = 100000;
  const MAX_BAGS = 255;

  function fail(message) { throw new Error(message); }
  function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function elementImage(id, elementIds = []) {
    const imageId = [...elementIds.filter((value) => value !== id), id].find((value) => /^\d+$/.test(value));
    return imageId ? `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(imageId)}.jpg` : '';
  }
  function imageElementId(image) {
    return String(image || '').match(/\/elements\/([^/?#]+)\.(?:jpe?g|png|webp)(?:[?#]|$)/i)?.[1] || '';
  }
  function photoPath(image) {
    let url;
    try { url = new URL(String(image || '')); } catch { return ''; }
    if (url.origin !== PHOTO_CDN) return '';
    const path = url.pathname;
    return /^\/media\/parts\/photos\/[A-Za-z0-9._/-]+$/.test(path)
      && !path.split('/').some((segment) => segment === '.' || segment === '..')
      ? path
      : '';
  }
  function photoUrl(path) { return path ? `${PHOTO_CDN}${path}` : ''; }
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
  function commonPrefixLength(left, right) {
    let length = 0;
    while (length < left.length && length < right.length && left[length] === right[length]) length++;
    if (length && /[\uD800-\uDBFF]/.test(left[length - 1]) && /[\uDC00-\uDFFF]/.test(right[length] || '')) length--;
    return length;
  }
  function floorLog2(value) {
    let result = -1;
    for (let remaining = value; remaining > 0n; remaining >>= 1n) result++;
    return result;
  }
  function writeBytes(output, bytes) {
    for (const byte of bytes) output.push(byte);
  }
  function bitsForCount(count) { return count <= 1 ? 0 : Math.ceil(Math.log2(count)); }
  function readBytes(bytes, cursor, length) {
    if (!Number.isSafeInteger(length) || length < 0 || cursor.offset + length > bytes.length) fail('The QR payload ended unexpectedly.');
    const result = bytes.subarray(cursor.offset, cursor.offset + length);
    cursor.offset += length;
    return result;
  }
  function encodeEliasFano(output, ids) {
    writeVarint(output, ids.length);
    if (!ids.length) return;
    const values = ids.map(BigInt);
    const base = values[0], upper = values.at(-1) - base;
    const lowBits = Math.max(0, floorLog2(upper / BigInt(values.length)));
    const shift = BigInt(lowBits);
    writeVarint(output, base);
    writeVarint(output, upper);
    writeVarint(output, lowBits);

    const lowBytes = new Uint8Array(Math.ceil(values.length * lowBits / 8));
    const lowMask = lowBits ? (1n << shift) - 1n : 0n;
    let bitOffset = 0;
    values.forEach((value) => {
      const low = (value - base) & lowMask;
      for (let bit = 0; bit < lowBits; bit++, bitOffset++) {
        if ((low >> BigInt(bit)) & 1n) lowBytes[bitOffset >> 3] |= 1 << (bitOffset & 7);
      }
    });

    const highBitCount = Number((upper >> shift) + BigInt(values.length));
    const highBytes = new Uint8Array(Math.ceil(highBitCount / 8));
    values.forEach((value, index) => {
      const position = Number(((value - base) >> shift) + BigInt(index));
      highBytes[position >> 3] |= 1 << (position & 7);
    });
    writeBytes(output, lowBytes);
    writeBytes(output, highBytes);
  }
  function decodeEliasFano(bytes, cursor) {
    const count = readNumber(bytes, cursor, MAX_ITEMS);
    if (!count) return [];
    const base = readVarint(bytes, cursor), upper = readVarint(bytes, cursor);
    const lowBits = readNumber(bytes, cursor, 69);
    if (base + upper >= 1n << 70n || lowBits !== Math.max(0, floorLog2(upper / BigInt(count)))) {
      fail('The QR payload contains invalid Elias-Fano Element IDs.');
    }

    const lowByteCount = Math.ceil(count * lowBits / 8);
    const highBitCount = Number((upper >> BigInt(lowBits)) + BigInt(count));
    if (highBitCount > count * 3) fail('The QR payload contains an oversized Elias-Fano index.');
    const lowBytes = readBytes(bytes, cursor, lowByteCount);
    const highBytes = readBytes(bytes, cursor, Math.ceil(highBitCount / 8));
    const shift = BigInt(lowBits), values = [];
    let lowBitOffset = 0, highIndex = 0;
    for (let index = 0; index < count; index++) {
      let low = 0n;
      for (let bit = 0; bit < lowBits; bit++, lowBitOffset++) {
        if ((lowBytes[lowBitOffset >> 3] >> (lowBitOffset & 7)) & 1) low |= 1n << BigInt(bit);
      }
      while (highIndex < highBitCount && !((highBytes[highIndex >> 3] >> (highIndex & 7)) & 1)) highIndex++;
      if (highIndex >= highBitCount) fail('The QR payload contains an incomplete Elias-Fano index.');
      const high = BigInt(highIndex - index);
      const offset = (high << shift) + low;
      if (offset > upper) fail('The QR payload contains an out-of-range Elias-Fano Element ID.');
      values.push((base + offset).toString());
      highIndex++;
    }
    for (let bit = highIndex; bit < highBitCount; bit++) {
      if ((highBytes[bit >> 3] >> (bit & 7)) & 1) fail('The QR payload contains excess Elias-Fano values.');
    }
    return values;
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
  function urlPayloadFromHash(hash) {
    const match = String(hash).match(/^#qr=([0-9A-Z$*+./:-]+)$/);
    return match?.[1] || '';
  }
  function fragmentId(payload) {
    let hash = 2166136261;
    for (let index = 0; index < payload.length; index++) hash = Math.imul(hash ^ payload.charCodeAt(index), 16777619) >>> 0;
    return hash.toString(36).toUpperCase();
  }
  function splitPayload(payload, chunkLength = 4000) {
    if (!/^[0-9A-Z$*+./:-]+$/.test(payload) || !Number.isSafeInteger(chunkLength) || chunkLength < 1) {
      fail('The QR transfer cannot be split into valid parts.');
    }
    const total = Math.ceil(payload.length / chunkLength);
    if (total > 128) fail('This transfer needs more than 128 QR codes.');
    const id = fragmentId(payload);
    return Array.from({ length: total }, (_, index) => ({
      id,
      index: index + 1,
      total,
      payload: payload.slice(index * chunkLength, (index + 1) * chunkLength),
    }));
  }
  function bagBundleId(payloads) {
    return fragmentId(payloads.map((payload) => `${payload.length}:${payload}`).join('|'));
  }
  function bagPartFromHash(hash) {
    const match = String(hash).match(/^#qrbag=([0-9A-Z]+)\$(\d+)\$(\d+)\$([0-9A-Z$*+./:-]+)$/);
    if (!match) return null;
    const index = Number(match[2]), total = Number(match[3]);
    if (!Number.isSafeInteger(index) || !Number.isSafeInteger(total) || total < 2 || total > MAX_BAGS + 1 || index < 1 || index > total) {
      fail('This bag QR has invalid numbering.');
    }
    return { id: match[1], index, total, payload: match[4] };
  }
  function bagPartFromText(text) {
    if (typeof text !== 'string') return null;
    if (/^https?:\/\//i.test(text)) {
      let url;
      try { url = new URL(text); }
      catch { fail('The bag QR link is not a valid URL.'); }
      return bagPartFromHash(url.hash);
    }
    return bagPartFromHash(text);
  }
  function assembleBagParts(parts) {
    if (!Array.isArray(parts) || parts.length < 2 || parts.length > MAX_BAGS + 1) fail('Scan every bag QR before importing the transfer.');
    const { id, total } = parts[0];
    if (parts.length !== total) fail('Some bag QRs are missing.');
    const payloads = Array(total);
    for (const part of parts) {
      if (part.id !== id || part.total !== total || part.index < 1 || part.index > total || payloads[part.index - 1] !== undefined || !/^[0-9A-Z$*+./:-]+$/.test(part.payload)) {
        fail('The bag QRs do not belong to the same transfer.');
      }
      payloads[part.index - 1] = part.payload;
    }
    if (payloads.some((payload) => typeof payload !== 'string')) fail('Some bag QRs are missing.');
    if (bagBundleId(payloads) !== id) fail('The bag QRs failed their integrity check.');
    return payloads;
  }
  function printSizeMm(version) {
    if (!Number.isInteger(version) || version < 1 || version > 40) fail('The QR code has an invalid version.');
    const totalModules = 17 + version * 4 + 8;
    return Math.max(40, Math.ceil(totalModules * 0.8));
  }
  function fragmentFromHash(hash) {
    const match = String(hash).match(/^#qrpart=([0-9A-Z]+)\$(\d+)\$(\d+)\$([0-9A-Z$*+./:-]+)$/);
    if (!match) return null;
    const index = Number(match[2]), total = Number(match[3]);
    if (!Number.isSafeInteger(index) || !Number.isSafeInteger(total) || total < 2 || total > 128 || index < 1 || index > total) {
      fail('This QR transfer part has invalid numbering.');
    }
    return { id: match[1], index, total, payload: match[4] };
  }
  function fragmentFromText(text) {
    if (typeof text !== 'string') return null;
    if (/^https?:\/\//i.test(text)) {
      let url;
      try { url = new URL(text); }
      catch { fail('The QR link is not a valid URL.'); }
      return fragmentFromHash(url.hash);
    }
    return fragmentFromHash(text);
  }
  async function encodeBagTransfers(state) {
    if (!Array.isArray(state.inventory) || !Array.isArray(state.bags)) fail('The inventory cannot be split into bag QR codes.');
    const inventory = state.inventory.filter((item) => item.isSpare !== true);
    if (!inventory.length) fail('There are no regular parts to include in bag QR codes.');
    const assigned = new Set(state.bags.map((bag) => bag.id));
    const groups = [];
    const unsorted = inventory.filter((item) => !item.bagId);
    if (unsorted.length) groups.push({ bag: null, items: unsorted });
    for (const bag of state.bags) {
      const items = inventory.filter((item) => item.bagId === bag.id);
      groups.push({ bag, items });
    }
    if (!groups.length) fail('There are no bags or unsorted parts to include in bag QR codes.');
    if (inventory.some((item) => item.bagId && !assigned.has(item.bagId))) fail('A part is assigned to a bag that no longer exists.');
    const encoded = [];
    for (const group of groups) {
      const transfer = await encode({
        ...state,
        bags: group.bag ? [{ ...group.bag }] : [],
        inventory: group.items.map((item) => ({ ...item })),
      });
      encoded.push({
        payload: transfer.urlPayload,
        bagId: group.bag?.id || '',
        bagName: group.bag?.name || 'Unsorted',
        entryCount: group.items.length,
        compressedBytes: transfer.compressedBytes,
      });
    }
    if (encoded.length < 2) fail('The inventory has only one bag; it cannot be reduced to one QR per bag.');
    const id = bagBundleId(encoded.map((part) => part.payload));
    const total = encoded.length;
    return {
      id,
      total,
      parts: encoded.map((part, index) => ({ ...part, id, index: index + 1, total })),
    };
  }
  async function decodeBagTransfers(parts) {
    const payloads = assembleBagParts(parts);
    const transfers = [];
    for (const payload of payloads) transfers.push(await decode(`${PREFIX}${payload}`));
    const first = transfers[0];
    if (transfers.some((transfer) => transfer.setId !== first.setId || transfer.setName !== first.setName)) {
      fail('The bag QRs describe different sets.');
    }
    const bags = [], inventory = [];
    for (const transfer of transfers) {
      if (transfer.bags.length > 1 || (transfer.bags.length === 0 && transfer.inventory.some((item) => item.bagId))) {
        fail('A bag QR contains an invalid bag assignment.');
      }
      const sourceBagId = transfer.bags[0]?.id || '';
      const targetBagId = sourceBagId ? `qr-bag-${bags.length + 1}` : '';
      if (transfer.bags[0]) bags.push({ id: targetBagId, name: transfer.bags[0].name });
      for (const item of transfer.inventory) {
        if (item.bagId !== sourceBagId) fail('A bag QR contains parts assigned to a different bag.');
        const mergedItem = { ...item, bagId: targetBagId };
        mergedItem.key = `${mergedItem.id}::${mergedItem.colorId}@${targetBagId}`;
        inventory.push(mergedItem);
      }
    }
    return { ...first, inventory, bags, activeBag: 'unassigned' };
  }
  function assembleFragments(fragments) {
    if (!Array.isArray(fragments) || fragments.length < 2) fail('Scan every QR part before importing the transfer.');
    const { id, total } = fragments[0];
    if (fragments.length !== total) fail('Some QR parts are missing.');
    const parts = Array(total);
    for (const fragment of fragments) {
      if (fragment.id !== id || fragment.total !== total || fragment.index < 1 || fragment.index > total || parts[fragment.index - 1]) {
        fail('The QR parts do not belong to the same transfer.');
      }
      parts[fragment.index - 1] = fragment.payload;
    }
    if (parts.some((part) => typeof part !== 'string')) fail('Some QR parts are missing.');
    const payload = parts.join('');
    if (fragmentId(payload) !== id) fail('The QR parts failed their integrity check.');
    return payload;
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
  function serialize(state, idEncoding = 'delta', entryEncoding = 'varint') {
    if (!Array.isArray(state.inventory)) fail('The inventory cannot be included in the QR code.');
    const inventory = state.inventory.filter((item) => item.isSpare !== true);
    if (inventory.length > MAX_ITEMS) fail('The QR transfer supports up to 100,000 part entries.');
    if (!Array.isArray(state.bags) || state.bags.length > MAX_BAGS) fail('The QR transfer supports up to 255 bags.');

    const bagIndex = new Map(state.bags.map((bag, index) => [bag.id, index + 1]));
    const colorInfo = new Map();
    const itemGroups = new Map();
    const partMetadata = new Map();
    for (const item of inventory) {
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
      const metadata = partMetadata.get(id) || { elementIds: new Set([id]), imageId: '', photoPath: '' };
      for (const elementId of item.elementIds || []) {
        const normalizedId = String(elementId).trim();
        if (normalizedId) metadata.elementIds.add(normalizedId);
      }
      const imageId = imageElementId(item.image);
      if (imageId) {
        metadata.elementIds.add(imageId);
        if (!metadata.imageId) metadata.imageId = imageId;
      }
      if (!metadata.photoPath) metadata.photoPath = photoPath(item.image);
      partMetadata.set(id, metadata);
    }

    const partIds = [...itemGroups.keys()].sort(comparePartIds);
    const numericPartIds = partIds.filter(isCanonicalNumber);
    const textPartIds = partIds.filter((id) => !isCanonicalNumber(id));
    const colors = [...colorInfo.values()].sort((a, b) => compareText(a.id, b.id));
    if (colors.length > 4096) fail('The QR transfer supports up to 4,096 colors.');
    const colorIndex = new Map(colors.map((color, index) => [color.id, index]));
    const encodingMode = { delta: 0, prefix: 1, 'elias-fano': 2 }[idEncoding];
    if (encodingMode === undefined) fail('The QR payload uses an unsupported Element ID encoding.');
    const entryMode = { varint: 0, bitpack: 1 }[entryEncoding];
    if (entryMode === undefined) fail('The QR payload uses an unsupported inventory entry encoding.');
    const output = [...MAGIC, encodingMode, entryMode];

    writeString(output, state.setId || '', 256);
    writeString(output, state.setName || '', 1024);
    writeVarint(output, state.bags.length);
    for (const bag of state.bags) writeString(output, bag.name || '', 1024);

    if (idEncoding === 'prefix') {
      writeVarint(output, partIds.length);
      let previousId = '';
      for (const id of partIds) {
        const prefixLength = commonPrefixLength(previousId, id);
        writeVarint(output, prefixLength);
        writeString(output, id.slice(prefixLength), 256);
        previousId = id;
      }
    } else if (idEncoding === 'elias-fano') {
      encodeEliasFano(output, numericPartIds);
      writeVarint(output, textPartIds.length);
      for (const id of textPartIds) writeString(output, id, 256);
    } else {
      writeVarint(output, numericPartIds.length);
      let previousPartId = 0n;
      for (const id of numericPartIds) {
        const value = BigInt(id);
        writeVarint(output, value - previousPartId);
        previousPartId = value;
      }
      writeVarint(output, textPartIds.length);
      for (const id of textPartIds) writeString(output, id, 256);
    }

    writeVarint(output, partIds.length);
    for (const id of partIds) {
      const metadata = partMetadata.get(id);
      const sortedAlternateIds = [...metadata.elementIds].filter((elementId) => elementId !== id).sort(comparePartIds);
      const alternateIds = metadata.imageId && metadata.imageId !== id
        ? [metadata.imageId, ...sortedAlternateIds.filter((elementId) => elementId !== metadata.imageId)]
        : sortedAlternateIds;
      if (alternateIds.length > 32) fail('The QR transfer supports up to 32 alternate Element IDs per part.');
      writeVarint(output, alternateIds.length);
      for (const elementId of alternateIds) writeString(output, elementId, 256);
    }

    const photos = partIds.map((id, index) => ({ index, path: partMetadata.get(id).photoPath })).filter(({ path }) => path);
    writeVarint(output, photos.length);
    for (const photo of photos) {
      writeVarint(output, photo.index);
      writeString(output, photo.path, 2048);
    }

    writeVarint(output, colors.length);
    for (const color of colors) {
      writeString(output, color.id, 256);
      writeString(output, color.name, 1024);
      writeString(output, color.rgb, 16);
    }
    writeVarint(output, inventory.length);
    const rowsByPart = partIds.map((id) => itemGroups.get(id).sort((a, b) => colorIndex.get(a.colorId) - colorIndex.get(b.colorId) || a.bagIndex - b.bagIndex || a.quantity - b.quantity));
    if (entryMode === 0) {
      const bagStride = state.bags.length + 1;
      for (const rows of rowsByPart) {
        writeVarint(output, rows.length);
        for (const row of rows) {
          writeVarint(output, colorIndex.get(row.colorId) * bagStride + row.bagIndex);
          writeVarint(output, row.quantity);
        }
      }
    } else {
      const rowBitWidth = bitsForCount(colors.length) + bitsForCount(state.bags.length + 1);
      for (const rows of rowsByPart) writeVarint(output, rows.length);
      const packedBytes = new Uint8Array(Math.ceil(inventory.length * rowBitWidth / 8));
      let bitOffset = 0;
      for (const rows of rowsByPart) {
        for (const row of rows) {
          const packed = colorIndex.get(row.colorId) + row.bagIndex * (2 ** bitsForCount(colors.length));
          for (let bit = 0; bit < rowBitWidth; bit++, bitOffset++) {
            if (Math.floor(packed / (2 ** bit)) % 2) packedBytes[bitOffset >> 3] |= 1 << (bitOffset & 7);
          }
        }
      }
      writeBytes(output, packedBytes);
      for (const rows of rowsByPart) for (const row of rows) writeVarint(output, row.quantity);
    }
    return new Uint8Array(output);
  }
  function deserializeRemoteLegacy(bytes) {
    const cursor = { offset: 4 };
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
        const elementIds = [id];
        const item = { id, elementIds, name: `Part ${id}`, quantity, image: elementImage(id, elementIds), color: color.name, colorId: color.id, colorRgb: color.rgb, bagId };
        item.key = `${id}::${color.id}@${bagId}`;
        inventory.push(item);
        if (inventory.length > entryCount) fail('The QR payload contains too many part entries.');
      }
    }
    if (inventory.length !== entryCount || cursor.offset !== bytes.length) fail('The QR payload is incomplete or contains extra data.');
    return { setId, setName, inventory, bags, activeBag: 'unassigned' };
  }
  function deserialize(bytes) {
    if (bytes.length >= 4 && bytes[0] === 66 && bytes[1] === 82 && bytes[2] === 81 && bytes[3] === 1) {
      return deserializeRemoteLegacy(bytes);
    }
    const cursor = { offset: 0 };
    const isLegacy = bytes.length >= LEGACY_MAGIC.length && LEGACY_MAGIC.every((byte, index) => bytes[index] === byte);
    const isPrevious = bytes.length >= PREVIOUS_MAGIC.length && PREVIOUS_MAGIC.every((byte, index) => bytes[index] === byte);
    const isCurrent = bytes.length >= MAGIC.length && MAGIC.every((byte, index) => bytes[index] === byte);
    if (!isLegacy && !isPrevious && !isCurrent) fail('This is not a Brick QR transfer.');
    const hasPhotoPaths = isCurrent;
    cursor.offset = MAGIC.length;
    if (cursor.offset >= bytes.length) fail('The QR payload ended unexpectedly.');
    const idEncoding = bytes[cursor.offset++];
    if (cursor.offset >= bytes.length) fail('The QR payload ended unexpectedly.');
    const entryEncoding = bytes[cursor.offset++];
    if (idEncoding !== 0 && idEncoding !== 1 && idEncoding !== 2) fail('The QR payload uses an unsupported Element ID encoding.');
    if (entryEncoding !== 0 && entryEncoding !== 1) fail('The QR payload uses an unsupported inventory entry encoding.');
    const setId = readString(bytes, cursor, 256);
    const setName = readString(bytes, cursor, 1024);
    const bagCount = readNumber(bytes, cursor, MAX_BAGS);
    const bags = [];
    for (let index = 0; index < bagCount; index++) bags.push({ id: `qr-bag-${index + 1}`, name: readString(bytes, cursor, 1024) });

    const partIds = [];
    if (idEncoding === 1) {
      const count = readNumber(bytes, cursor, MAX_ITEMS);
      let previousId = '';
      for (let index = 0; index < count; index++) {
        const prefixLength = readNumber(bytes, cursor, 256);
        if (prefixLength > previousId.length || (prefixLength && /[\uD800-\uDBFF]/.test(previousId[prefixLength - 1]) && /[\uDC00-\uDFFF]/.test(previousId[prefixLength] || ''))) {
          fail('The QR payload contains an invalid Element ID prefix.');
        }
        const id = previousId.slice(0, prefixLength) + readString(bytes, cursor, 256);
        if (!id) fail('The QR payload has an invalid Element ID.');
        partIds.push(id);
        previousId = id;
      }
    } else if (idEncoding === 2) {
      partIds.push(...decodeEliasFano(bytes, cursor));
      const textCount = readNumber(bytes, cursor, MAX_ITEMS - partIds.length);
      for (let index = 0; index < textCount; index++) {
        const id = readString(bytes, cursor, 256);
        if (!id || isCanonicalNumber(id)) fail('The QR payload has an invalid Element ID.');
        partIds.push(id);
      }
    } else {
      const numericCount = readNumber(bytes, cursor, MAX_ITEMS);
      let partId = 0n;
      for (let index = 0; index < numericCount; index++) {
        const delta = readVarint(bytes, cursor);
        if (!delta && index > 0) fail('The QR payload has an invalid Element ID.');
        partId += delta;
        partIds.push(partId.toString());
      }
      const textCount = readNumber(bytes, cursor, MAX_ITEMS - numericCount);
      for (let index = 0; index < textCount; index++) {
        const id = readString(bytes, cursor, 256);
        if (!id || isCanonicalNumber(id)) fail('The QR payload has an invalid Element ID.');
        partIds.push(id);
      }
    }
    for (let index = 1; index < partIds.length; index++) {
      if (comparePartIds(partIds[index - 1], partIds[index]) >= 0) fail('The QR part identifiers are not ordered correctly.');
    }
    const metadataById = new Map();
    if (!isLegacy) {
      const metadataCount = readNumber(bytes, cursor, MAX_ITEMS);
      if (metadataCount !== partIds.length) fail('The QR payload contains incomplete part details.');
      for (const id of partIds) {
        const alternateCount = readNumber(bytes, cursor, 32);
        const elementIds = [id];
        for (let index = 0; index < alternateCount; index++) {
          const elementId = readString(bytes, cursor, 256);
          if (!elementId || elementIds.includes(elementId)) fail('The QR payload contains invalid alternate Element IDs.');
          elementIds.push(elementId);
        }
        metadataById.set(id, { elementIds });
      }
    } else {
      for (const id of partIds) metadataById.set(id, { elementIds: [id] });
    }

    const photoPaths = new Map();
    if (hasPhotoPaths) {
      const photoCount = readNumber(bytes, cursor, partIds.length);
      let previousIndex = -1;
      for (let index = 0; index < photoCount; index++) {
        const partIndex = readNumber(bytes, cursor, Math.max(0, partIds.length - 1));
        const path = readString(bytes, cursor, 2048);
        if (partIndex <= previousIndex || !photoPath(`${PHOTO_CDN}${path}`)) fail('The QR payload contains an invalid part photo.');
        photoPaths.set(partIds[partIndex], path);
        previousIndex = partIndex;
      }
    }

    const colorCount = readNumber(bytes, cursor, 4096);
    const colors = [];
    for (let index = 0; index < colorCount; index++) {
      colors.push({ id: readString(bytes, cursor, 256), name: readString(bytes, cursor, 1024), rgb: readString(bytes, cursor, 16) });
      if (index && compareText(colors[index - 1].id, colors[index].id) >= 0) fail('The QR color identifiers are not ordered correctly.');
    }
    const entryCount = readNumber(bytes, cursor, MAX_ITEMS);
    if ((entryCount === 0) !== (partIds.length === 0) || (entryCount > 0 && !colorCount)) fail('The QR payload contains no parts or colors.');
    const inventory = [];
    if (entryEncoding === 0) {
      const bagStride = bagCount + 1;
      let decodedRows = 0;
      for (const id of partIds) {
        const groupLength = readNumber(bytes, cursor, entryCount - decodedRows);
        decodedRows += groupLength;
        for (let row = 0; row < groupLength; row++) {
          const packed = readNumber(bytes, cursor);
          const colorIndex = Math.floor(packed / bagStride), assignedBag = packed % bagStride;
          const quantity = readNumber(bytes, cursor);
          if (colorIndex >= colors.length || quantity < 1) fail('The QR payload contains an invalid part entry.');
          const color = colors[colorIndex];
          const bagId = assignedBag ? bags[assignedBag - 1]?.id : '';
          if (assignedBag && !bagId) fail('The QR payload refers to an unknown bag.');
          const metadata = metadataById.get(id);
          const item = { id, ...metadata, name: `Part ${id}`, quantity, image: photoUrl(photoPaths.get(id)) || elementImage(id, metadata.elementIds), color: color.name, colorId: color.id, colorRgb: color.rgb, bagId };
          item.key = `${id}::${color.id}@${bagId}`;
          inventory.push(item);
        }
      }
      if (decodedRows !== entryCount) fail('The QR payload contains an invalid number of inventory entries.');
    } else {
      const groupLengths = [];
      let groupedRows = 0;
      for (const id of partIds) {
        const groupLength = readNumber(bytes, cursor, entryCount - groupedRows);
        groupLengths.push(groupLength);
        groupedRows += groupLength;
      }
      if (groupedRows !== entryCount) fail('The QR payload contains an invalid number of packed inventory entries.');
      const colorBits = bitsForCount(colors.length), bagBits = bitsForCount(bagCount + 1);
      const rowBitWidth = colorBits + bagBits;
      const packedBytes = readBytes(bytes, cursor, Math.ceil(entryCount * rowBitWidth / 8));
      const entries = [];
      let bitOffset = 0;
      for (let index = 0; index < partIds.length; index++) {
        for (let row = 0; row < groupLengths[index]; row++) {
          let packed = 0;
          for (let bit = 0; bit < rowBitWidth; bit++, bitOffset++) {
            packed |= ((packedBytes[bitOffset >> 3] >> (bitOffset & 7)) & 1) << bit;
          }
          const colorIndex = packed % (2 ** colorBits);
          const assignedBag = Math.floor(packed / (2 ** colorBits));
          const bagId = assignedBag ? bags[assignedBag - 1]?.id : '';
          if (colorIndex >= colors.length || assignedBag > bagCount || (assignedBag && !bagId)) {
            fail('The QR payload contains an invalid packed inventory entry.');
          }
          entries.push({ id: partIds[index], colorIndex, bagId });
        }
      }
      for (let bit = bitOffset; bit < packedBytes.length * 8; bit++) {
        if ((packedBytes[bit >> 3] >> (bit & 7)) & 1) fail('The QR payload contains invalid packed padding bits.');
      }
      for (const entry of entries) {
        const quantity = readNumber(bytes, cursor);
        if (quantity < 1) fail('The QR payload contains an invalid part quantity.');
        const color = colors[entry.colorIndex];
        const metadata = metadataById.get(entry.id);
        const item = { id: entry.id, ...metadata, name: `Part ${entry.id}`, quantity, image: photoUrl(photoPaths.get(entry.id)) || elementImage(entry.id, metadata.elementIds), color: color.name, colorId: color.id, colorRgb: color.rgb, bagId: entry.bagId };
        item.key = `${entry.id}::${color.id}@${entry.bagId}`;
        inventory.push(item);
      }
    }
    if (inventory.length !== entryCount || cursor.offset !== bytes.length) fail('The QR payload is incomplete or contains extra data.');
    return { setId, setName, inventory, bags, activeBag: 'unassigned' };
  }
  async function encode(state) {
    let best = null;
    for (const idEncoding of ['delta', 'prefix', 'elias-fano']) {
      for (const entryEncoding of ['varint', 'bitpack']) {
        const bytes = serialize(state, idEncoding, entryEncoding);
        const compressed = await transform(bytes, root.CompressionStream);
        if (!best || compressed.length < best.compressed.length) best = { bytes, compressed };
      }
    }
    const urlPayload = base43Encode(best.compressed);
    return { text: PREFIX + urlPayload, urlPayload, compressedBytes: best.compressed.length, rawBytes: best.bytes.length };
  }
  async function decode(text) {
    if (typeof text !== 'string') fail('This QR code is not a Brick inventory transfer.');
    let payload = text;
    if (/^https?:\/\//i.test(payload)) {
      let url;
      try { url = new URL(payload); }
      catch { fail('The QR link is not a valid URL.'); }
      const urlPayload = urlPayloadFromHash(url.hash);
      if (!urlPayload) fail('This URL does not contain a Brick QR transfer.');
      payload = PREFIX + urlPayload;
    }
    const prefix = payload.match(/^BRICKQR([12567]):/);
    if (!prefix) {
      fail('This QR code is not a Brick inventory transfer.');
    }
    const encoded = payload.slice(prefix[0].length);
    const compressed = prefix[1] === '1' ? base45Decode(encoded) : base43Decode(encoded);
    const bytes = await transform(compressed, root.DecompressionStream, MAX_DECOMPRESSED_BYTES);
    return deserialize(bytes);
  }

  const api = { encode, decode, encodeBagTransfers, decodeBagTransfers, serialize, deserialize, base45Encode, base45Decode, base43Encode, base43Decode, urlPayloadFromHash, splitPayload, printSizeMm, fragmentFromHash, fragmentFromText, assembleFragments, bagPartFromHash, bagPartFromText, assembleBagParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickQRTransfer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

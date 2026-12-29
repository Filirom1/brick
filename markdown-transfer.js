(function (root) {
  function fail(message) { throw new Error(message); }
  function escapeMarkdown(value) {
    return String(value ?? '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ');
  }
  function unescapeMarkdown(value) {
    return value.replace(/\\([\\|])/g, '$1');
  }
  function splitMarkdownFields(line) {
    const fields = [];
    let field = '', escaped = false;
    for (const character of line) {
      if (character === '|' && !escaped) {
        fields.push(field.trim());
        field = '';
      } else {
        field += character;
      }
      if (character === '\\') escaped = !escaped;
      else escaped = false;
    }
    fields.push(field.trim());
    return fields;
  }
  function parseReadableEntry(line) {
    const fields = splitMarkdownFields(line);
    if (fields.length !== 4) return null;
    const entry = fields[0].match(/^\s*-\s+\[[ xX]\]\s+(.+?)\s*$/);
    const identifiers = fields[2].match(/^(?:P[^\s#|`]+|#[^\s#|`]+)(?:\s+#[^\s#|`]+)*$/);
    const quantity = fields[3].match(/^×\s+([1-9]\d*)$/);
    if (!entry || !quantity || !identifiers) return null;
    const ids = identifiers[0].match(/P[^\s#|`]+|#[^\s#|`]+/g);
    const id = ids[0].startsWith('P') ? ids[0] : ids[0].slice(1);
    const elementIds = ids.filter((value) => value.startsWith('#')).map((value) => value.slice(1));
    const count = Number(quantity[1]);
    if (!Number.isSafeInteger(count)) fail('The Markdown contains an invalid quantity.');
    return {
      id,
      name: unescapeMarkdown(entry[1].trim()),
      color: unescapeMarkdown(fields[1]) === '—' ? '' : unescapeMarkdown(fields[1]),
      quantity: count,
      elementIds: [...new Set(elementIds)],
    };
  }
  function partKey(item) {
    const colorKey = item.colorId !== '' && item.colorId != null
      ? item.colorId
      : item.color ? `name:${item.color.toLocaleLowerCase('en')}` : '';
    return `${item.id}::${colorKey}`;
  }
  function elementImage(id, elementIds) {
    const alternateIds = elementIds.map(String).filter((value) => value !== id);
    const imageId = [...alternateIds, id].find((value) => /^\d+$/.test(value));
    return imageId ? `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(imageId)}.jpg` : '';
  }

  function serialize(state) {
    if (!Array.isArray(state.inventory)) fail('There are no parts to export.');
    const inventory = state.inventory.filter((item) => item.isSpare !== true);
    if (!inventory.length) fail('There are no regular parts to export.');
    const setId = String(state.setId || 'Unnumbered set');
    const setName = String(state.setName || '').trim();
    const heading = `# ${escapeMarkdown(setId)}${setName ? ` — ${escapeMarkdown(setName)}` : ''}`;
    const lines = [heading, ''];
    const instructionsUrl = String(state.instructionsUrl || '').trim();
    if (instructionsUrl) lines.push(`[LEGO building instructions PDF](${instructionsUrl})`, '');
    const groups = [{ id: '', name: 'Unsorted' }, ...state.bags];
    for (const bag of groups) {
      const items = inventory.filter((item) => (item.bagId || '') === bag.id);
      if (!items.length) continue;
      lines.push(`## ${escapeMarkdown(bag.name)}`);
      for (const item of items) {
        const partId = String(item.id ?? '').trim();
        const isPartId = partId.startsWith('P');
        const elementIds = [...new Set([...(isPartId ? [] : [partId]), ...(item.elementIds || []).map((id) => String(id).trim()).filter((id) => id && !id.startsWith('P'))])];
        const quantity = Number(item.quantity);
        if (!partId || (isPartId && partId.length === 1) || elementIds.some((id) => /[\s#|`\\]/.test(id)) || !Number.isSafeInteger(quantity) || quantity < 1) {
          fail('The inventory contains an invalid part number or quantity.');
        }
        const name = String(item.name || `Part ${partId}`).trim();
        const color = String(item.color || '').trim() || '—';
        const identifiers = `${isPartId ? partId : `#${partId}`}${elementIds.filter((id) => id !== partId).map((id) => ` #${id}`).join('')}`;
        lines.push(`- [ ] ${escapeMarkdown(name)} | ${escapeMarkdown(color)} | ${identifiers} | × ${quantity}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  function deserialize(content) {
    let setId = '', setName = '', currentBag = '';
    const inventory = new Map(), bags = [];
    for (const raw of String(content).split(/\r?\n/)) {
      const heading = raw.match(/^#\s+(.+)$/);
      if (heading) {
        const title = unescapeMarkdown(heading[1].trim());
        const nameSeparator = title.indexOf(' — ');
        setId = nameSeparator < 0 ? title : title.slice(0, nameSeparator);
        setName = nameSeparator < 0 ? '' : title.slice(nameSeparator + 3);
        continue;
      }
      const bagHeading = raw.match(/^##\s+(.+)$/);
      if (bagHeading) {
        const name = unescapeMarkdown(bagHeading[1].trim());
        if (/^unsorted$/i.test(name)) {
          currentBag = '';
        } else {
          let bag = bags.find((item) => item.name === name);
          if (!bag) {
            bag = { id: `bag-import-${bags.length + 1}`, name };
            bags.push(bag);
          }
          currentBag = bag.id;
        }
        continue;
      }
      const readableEntry = parseReadableEntry(raw);
      const legacyLine = raw.match(/^\s*-\s+\[[ xX]\]\s+element_id:\s+`([^`]+)`\s+×\s+([1-9]\d*)(?:\s+·\s+element_ids:\s+`([^`]+)`)?\s*$/);
      if (!readableEntry && !legacyLine) continue;
      const id = readableEntry?.id || unescapeMarkdown(legacyLine[1].trim());
      const quantity = readableEntry?.quantity ?? Number(legacyLine[2]);
      const elementIds = readableEntry?.elementIds
        || [...new Set([id, ...(legacyLine[3] ? legacyLine[3].split(',').map((value) => unescapeMarkdown(value.trim())) : [])])];
      const item = {
        id,
        name: readableEntry?.name || `Part ${id}`,
        quantity,
        image: elementImage(id, elementIds),
        elementIds,
        color: readableEntry?.color || '',
        colorId: '',
        colorRgb: '',
        bagId: currentBag,
      };
      item.key = `${partKey(item)}@${currentBag}`;
      if (inventory.has(item.key)) inventory.get(item.key).quantity += quantity;
      else inventory.set(item.key, item);
    }
    if (!inventory.size) fail('No parts found. Expected a line like: - [ ] Plate 1 x 2 | Red | #1234567 or P3001 | × 1.');
    return { setId, setName, inventory: [...inventory.values()], bags, activeBag: 'unassigned' };
  }

  const api = { serialize, deserialize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickMarkdownTransfer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

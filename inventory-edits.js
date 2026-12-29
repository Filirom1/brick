(function (root) {
  function cloneItem(item) {
    return { ...item, elementIds: [...(item.elementIds || [])] };
  }

  function hasElementId(item, elementId) {
    return item.id === elementId || (item.elementIds || []).includes(elementId);
  }

  function editsObject(edits) {
    return edits && typeof edits === 'object' && !Array.isArray(edits) ? edits : {};
  }

  function addByElementId(inventory, value, bagId, edits) {
    const elementId = String(value || '').trim();
    if (!/^\d+$/.test(elementId)) throw new Error('Enter a numeric Element ID.');
    const manualEdits = editsObject(edits);
    const matches = inventory.filter((item) => item.isSpare !== true && hasElementId(item, elementId));
    const existing = matches.find((item) => item.bagId === bagId) || matches[0];
    if (existing) {
      existing.quantity += 1;
      existing.countChecked = false;
      existing.countTouched = false;
      delete existing.countedQuantity;
      const record = manualEdits[existing.key] || {
        deleted: false,
        quantityDelta: 0,
        quantityOverride: null,
        item: cloneItem(existing),
      };
      record.deleted = false;
      if (record.quantityOverride == null) record.quantityDelta = (record.quantityDelta || 0) + 1;
      else record.quantityOverride += 1;
      record.item = cloneItem(existing);
      manualEdits[existing.key] = record;
      return { item: existing, edits: manualEdits, addedToExisting: true };
    }

    const deletedEntry = Object.entries(manualEdits).find(([, record]) =>
      record.deleted && record.item?.isSpare !== true && hasElementId(record.item || {}, elementId));
    let item;
    let record;
    if (deletedEntry) {
      const [key, deletedRecord] = deletedEntry;
      item = cloneItem(deletedRecord.item);
      item.quantity = 1;
      item.bagId = bagId;
      item.isSpare = false;
      delete item.countedQuantity;
      item.countChecked = false;
      item.countTouched = false;
      record = { ...deletedRecord, deleted: false, quantityDelta: 0, quantityOverride: 1, item: cloneItem(item) };
      manualEdits[key] = record;
    } else {
      item = {
        id: elementId,
        isSpare: false,
        name: `Part ${elementId}`,
        designId: '',
        elementIds: [elementId],
        quantity: 1,
        image: `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(elementId)}.jpg`,
        color: '',
        colorId: '',
        colorRgb: '',
        bagId,
        key: `${elementId}::`,
      };
      record = { deleted: false, quantityDelta: 1, quantityOverride: null, item: cloneItem(item) };
      manualEdits[item.key] = record;
    }
    inventory.push(item);
    return { item, edits: manualEdits, addedToExisting: false };
  }

  function removeByKeys(inventory, keys, edits) {
    const manualEdits = editsObject(edits);
    const removed = inventory.filter((item) => keys.has(item.key));
    for (const item of removed) {
      manualEdits[item.key] = {
        deleted: true,
        quantityDelta: 0,
        quantityOverride: null,
        item: cloneItem(item),
      };
    }
    return { inventory: inventory.filter((item) => !keys.has(item.key)), edits: manualEdits, removed };
  }

  function findEditedItemIndex(inventory, key, fallback) {
    const exactIndex = inventory.findIndex((item) => item.key === key);
    if (exactIndex >= 0 || !fallback) return exactIndex;
    return inventory.findIndex((item) => item.isSpare === (fallback.isSpare === true)
      && hasElementId(item, fallback.id)
      && (!fallback.colorId || item.colorId === fallback.colorId));
  }

  function applyToApiInventory(apiInventory, currentInventory, bags, edits) {
    const bagIds = new Set(bags.map((bag) => bag.id));
    const currentByKey = new Map(currentInventory.map((item) => [item.key, item]));
    const inventory = apiInventory.map((item) => {
      const clone = cloneItem(item);
      const current = currentByKey.get(item.key);
      if (current?.bagId && bagIds.has(current.bagId)) clone.bagId = current.bagId;
      return clone;
    });
    for (const [key, record] of Object.entries(editsObject(edits))) {
      const index = findEditedItemIndex(inventory, key, record.item);
      if (record.deleted) {
        if (index >= 0) inventory.splice(index, 1);
        continue;
      }
      if (index >= 0) {
        const quantity = record.quantityOverride == null
          ? inventory[index].quantity + (record.quantityDelta || 0)
          : record.quantityOverride;
        inventory[index].quantity = Math.max(1, quantity);
        continue;
      }
      if (record.item) {
        const item = cloneItem(record.item);
        item.quantity = Math.max(1, record.quantityOverride ?? item.quantity);
        if (item.bagId && !bagIds.has(item.bagId)) item.bagId = '';
        inventory.push(item);
      }
    }
    return inventory;
  }

  const api = { addByElementId, removeByKeys, applyToApiInventory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickInventoryEdits = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

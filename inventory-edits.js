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

  function addByElementId(inventory, value, bagId, edits, quantity = 1) {
    const elementId = String(value || '').trim();
    if (!/^\d+$/.test(elementId)) throw new Error('Enter a numeric Element ID.');
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error('Part quantities must be positive whole numbers.');
    }
    const manualEdits = editsObject(edits);
    const matches = inventory.filter((item) => item.isSpare !== true && hasElementId(item, elementId));
    const existing = matches.find((item) => item.bagId === bagId) || matches[0];
    if (existing) {
      existing.quantity += quantity;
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
      if (record.quantityOverride == null) record.quantityDelta = (record.quantityDelta || 0) + quantity;
      else record.quantityOverride += quantity;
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
      item.quantity = quantity;
      item.bagId = bagId;
      item.isSpare = false;
      delete item.countedQuantity;
      item.countChecked = false;
      item.countTouched = false;
      record = { ...deletedRecord, deleted: false, quantityDelta: 0, quantityOverride: quantity, item: cloneItem(item) };
      manualEdits[key] = record;
    } else {
      item = {
        id: elementId,
        isSpare: false,
        name: `Part ${elementId}`,
        designId: '',
        elementIds: [elementId],
        quantity,
        image: `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(elementId)}.jpg`,
        color: '',
        colorId: '',
        colorRgb: '',
        bagId,
        key: `${elementId}::`,
      };
      record = { deleted: false, quantityDelta: quantity, quantityOverride: null, item: cloneItem(item) };
      manualEdits[item.key] = record;
    }
    inventory.push(item);
    return { item, edits: manualEdits, addedToExisting: false };
  }

  function setQuantityByKey(inventory, key, quantity, edits) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new Error('Part quantities must be positive whole numbers.');
    }
    const manualEdits = editsObject(edits);
    const item = inventory.find((entry) => entry.key === key);
    if (!item) return { inventory, edits: manualEdits, item: null, changed: false };
    if (item.quantity === quantity) return { inventory, edits: manualEdits, item, changed: false };
    item.quantity = quantity;
    item.countChecked = false;
    item.countTouched = false;
    delete item.countedQuantity;
    const record = manualEdits[item.key] || {
      deleted: false,
      quantityDelta: 0,
      quantityOverride: null,
      item: null,
    };
    record.deleted = false;
    record.quantityDelta = 0;
    record.quantityOverride = quantity;
    record.item = cloneItem(item);
    manualEdits[item.key] = record;
    return { inventory, edits: manualEdits, item, changed: true };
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

  function getInventoryDifferences(officialInventory, localInventory) {
    const officialByKey = new Map(officialInventory.map((item) => [item.key, item]));
    const localByKey = new Map(localInventory.map((item) => [item.key, item]));
    const keys = new Set([...officialByKey.keys(), ...localByKey.keys()]);
    return [...keys].flatMap((key) => {
      const official = officialByKey.get(key);
      const local = localByKey.get(key);
      const officialQuantity = official?.quantity || 0;
      const localQuantity = local?.quantity || 0;
      if (officialQuantity === localQuantity) return [];
      return [{
        key,
        item: cloneItem(official || local),
        officialQuantity,
        localQuantity,
        difference: officialQuantity - localQuantity,
      }];
    });
  }

  function reconcileInventory(officialInventory, localInventory, bags, selectedKeys) {
    const officialByKey = new Map(officialInventory.map((item) => [item.key, item]));
    const localByKey = new Map(localInventory.map((item) => [item.key, item]));
    const bagIds = new Set(bags.map((bag) => bag.id));
    const keys = new Set([...officialByKey.keys(), ...localByKey.keys()]);
    const selected = selectedKeys instanceof Set ? selectedKeys : new Set(selectedKeys);
    const inventory = [];

    for (const key of keys) {
      const official = officialByKey.get(key);
      const local = localByKey.get(key);
      let item;
      if (selected.has(key)) {
        if (official) item = cloneItem(official);
      } else if (official && local && official.quantity === local.quantity) {
        item = cloneItem(official);
      } else if (local) {
        item = cloneItem(local);
      }
      if (!item) continue;
      item.bagId = local?.bagId && bagIds.has(local.bagId) ? local.bagId : '';
      inventory.push(item);
    }

    const edits = {};
    const inventoryByKey = new Map(inventory.map((item) => [item.key, item]));
    for (const official of officialInventory) {
      const local = inventoryByKey.get(official.key);
      if (!local) {
        edits[official.key] = {
          deleted: true,
          quantityDelta: 0,
          quantityOverride: null,
          item: cloneItem(official),
        };
      } else if (local.quantity !== official.quantity) {
        edits[official.key] = {
          deleted: false,
          quantityDelta: 0,
          quantityOverride: local.quantity,
          item: cloneItem(local),
        };
      }
    }
    for (const local of inventory) {
      if (officialByKey.has(local.key)) continue;
      edits[local.key] = {
        deleted: false,
        quantityDelta: 0,
        quantityOverride: local.quantity,
        item: cloneItem(local),
      };
    }
    return { inventory, edits };
  }

  const api = { addByElementId, setQuantityByKey, removeByKeys, applyToApiInventory, getInventoryDifferences, reconcileInventory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickInventoryEdits = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

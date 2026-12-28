(function register(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrickReading = api;
})(globalThis, () => {
  function getCountedQuantity(item) {
    if (item.countedQuantity == null) return item.quantity;
    return Number.isInteger(item.countedQuantity) && item.countedQuantity >= 0
      ? Math.min(item.quantity, item.countedQuantity)
      : item.quantity;
  }

  function getMissingParts(inventory) {
    return inventory.flatMap((item) => {
      const counted = getCountedQuantity(item);
      return item.countChecked === true && counted < item.quantity
        ? [{ ...item, missingQuantity: item.quantity - counted }]
        : [];
    });
  }

  function updateCount(item, action) {
    const counted = getCountedQuantity(item);
    if (action === 'correct') {
      item.countedQuantity = item.quantity;
      item.countChecked = true;
      item.countTouched = true;
      return;
    }
    if (action === 'validate') {
      item.countChecked = true;
      item.countTouched = true;
      return;
    }
    if (action !== 'increment' && action !== 'decrement') throw new Error('Unknown count action.');
    const next = Math.max(0, Math.min(item.quantity, (counted ?? 0) + (action === 'increment' ? 1 : -1)));
    item.countedQuantity = next;
    item.countChecked = false;
    item.countTouched = true;
  }

  return { getCountedQuantity, getMissingParts, updateCount };
});

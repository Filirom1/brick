(function (root) {
  function normalize(row) {
    const part = row.part || row;
    const color = row.color || {};
    const elementId = String(part.element_id || row.element_id || '').trim();
    const designId = String(part.part_num ?? row.part_num ?? '').trim();
    const colorId = color.id ?? row.color_id ?? '';
    const image = String(part.part_img_url || row.part_img_url || '');
    const imageId = image.match(/\/elements\/([^/?#]+)\.(?:jpe?g|png|webp)(?:[?#]|$)/i)?.[1] || '';
    const id = elementId || imageId || (designId ? `P${designId}` : '');
    const isSpare = part.is_spare === true || row.is_spare === true;
    if (!id) throw new Error('An inventory entry is missing both element_id and part_num.');
    const additionalElementIds = Array.isArray(row.element_ids) ? row.element_ids : [];
    const elementIds = [...new Set([elementId, imageId, ...additionalElementIds].map(String).map((value) => value.trim()).filter(Boolean))];
    return {
      id,
      isSpare,
      name: String(part.name ?? row.name ?? `Part ${id}`),
      designId,
      elementIds,
      quantity: Math.max(1, Number(row.quantity ?? row.qty ?? 1) || 1),
      image: image || (id.startsWith('P') ? '' : `https://cdn.rebrickable.com/media/parts/elements/${encodeURIComponent(id)}.jpg`),
      color: String(color.name ?? row.color_name ?? ''),
      colorId: String(colorId),
      colorRgb: String(color.rgb ?? row.color_rgb ?? '').replace(/^#/, ''),
      bagId: '',
      key: `${id}::${String(colorId)}${isSpare ? '::spare' : ''}`,
    };
  }

  const api = { normalize };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickPartNormalization = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

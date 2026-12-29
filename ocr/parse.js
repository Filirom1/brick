(function (root) {
  function fromPaddleResult(result) {
    const words = (Array.isArray(result?.lines) ? result.lines : [])
      .flatMap((line) => Array.isArray(line) ? line : [])
      .flatMap((word) => {
        const box = word?.box;
        if (
          typeof word?.text !== 'string'
          || !box
          || ![box.x, box.y, box.width, box.height].every(Number.isFinite)
        ) return [];
        const confidence = Number(word.confidence);
        return [{
          text: word.text,
          confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(100, confidence * 100)) : 0,
          bbox: {
            x0: box.x,
            y0: box.y,
            x1: box.x + box.width,
            y1: box.y + box.height,
          },
        }];
      });
    return {
      text: typeof result?.text === 'string' ? result.text : words.map((word) => word.text).join('\n'),
      words,
    };
  }

  function parseElementIds(input) {
    const text = typeof input === 'string' ? input : '';
    return [...new Set(text.match(/\d{6,}/g) || [])];
  }

  function parseRows(input) {
    const text = typeof input === 'string'
      ? input
      : input.flat().map((line) => typeof line === 'string' ? line : line.text).join('\n');
    const parts = new Map();
    const normalized = text.replace(/[×✕]/g, 'x');
    const patterns = [
      /(?:^|\D)(\d{1,4})\s*x\s*(\d{6,})(?!\d)/gi,
      /(?:^|\D)(\d{6,})\s*x\s*(\d{1,4})(?!\d)/gi,
    ];
    const matchedLines = new Set();
    const pairedIds = new Set();
    for (const pattern of patterns) {
      for (const match of normalized.matchAll(pattern)) {
        const quantityFirst = match[1].length <= 4 && match[2].length >= 3;
        const id = quantityFirst ? match[2] : match[1];
        const quantity = Number(quantityFirst ? match[1] : match[2]);
        parts.set(id, (parts.get(id) || 0) + quantity);
        pairedIds.add(id);
        const lineNumber = normalized.slice(0, match.index).split('\n').length - 1;
        const lastLineNumber = normalized.slice(0, match.index + match[0].length).split('\n').length - 1;
        for (let line = lineNumber; line <= lastLineNumber; line += 1) matchedLines.add(line);
      }
    }
    const lines = normalized.split(/\r?\n/);
    lines.forEach((line, index) => {
      const bareReference = line.match(/^\s*(\d{6,})\s*$/);
      if (!bareReference || pairedIds.has(bareReference[1])) return;
      const id = bareReference[1];
      parts.set(id, (parts.get(id) || 0) + 1);
      matchedLines.add(index);
    });
    return {
      parts: [...parts].map(([id, quantity]) => ({ id, quantity })),
      unrecognized: lines.filter((line, index) => line.trim() && !matchedLines.has(index)).length,
    };
  }

  function associateQuantities(parsed, words) {
    const references = [];
    const quantities = [];
    for (const [index, word] of words.entries()) {
      if (!word?.bbox) continue;
      const text = String(word.text || '').replace(/[×✕]/g, 'x').trim();
      const ids = text.match(/\d{6,}/g) || [];
      const inlineParts = /(?:\d{1,4}\s*x|x\s*\d{1,4})/i.test(text)
        ? parseRows(text).parts
        : [];
      for (const id of ids) {
        references.push({
          id,
          box: word.bbox,
          inlineQuantity: inlineParts.find((part) => part.id === id)?.quantity,
        });
      }
      if (!ids.length) {
        const explicit = text.match(/^(?:\s*(\d{1,4})\s*x|x\s*(\d{1,4})\s*)$/i);
        const bare = text.match(/^\d{1,4}$/);
        const quantity = explicit
          ? Number(explicit[1] || explicit[2])
          : bare ? Number(bare[0]) : null;
        if (quantity !== null) quantities.push({ index, quantity, explicit: Boolean(explicit), box: word.bbox });
      }
    }
    const distance = (first, second) => {
      const firstX = (first.x0 + first.x1) / 2;
      const firstY = (first.y0 + first.y1) / 2;
      const secondX = (second.x0 + second.x1) / 2;
      const secondY = (second.y0 + second.y1) / 2;
      return Math.hypot(firstX - secondX, firstY - secondY);
    };
    const isNear = (quantity, reference) => {
      const q = quantity.box;
      const r = reference.box;
      const scale = Math.max(12, q.y1 - q.y0, r.y1 - r.y0);
      const qCenterX = (q.x0 + q.x1) / 2;
      const qCenterY = (q.y0 + q.y1) / 2;
      const rCenterX = (r.x0 + r.x1) / 2;
      const rCenterY = (r.y0 + r.y1) / 2;
      const aligned = Math.abs(qCenterX - rCenterX) <= Math.max(scale * 2.5, (q.x1 - q.x0 + r.x1 - r.x0) / 2);
      const above = qCenterY <= rCenterY + scale * 0.5 && r.y0 - q.y1 <= scale * 3.5;
      const sameLine = Math.abs(qCenterY - rCenterY) <= scale && Math.max(0, r.x0 - q.x1, q.x0 - r.x1) <= scale * 3.5;
      return aligned && above || sameLine;
    };
    const usedQuantities = new Set();
    const totals = new Map();
    const hasSpatialQuantity = new Set();
    const associations = references.flatMap((reference) => {
      let quantity = reference.inlineQuantity;
      let quantityBox = reference.inlineQuantity ? reference.box : null;
      if (!quantity) {
        const nearby = quantities
          .filter((candidate) => !usedQuantities.has(candidate.index) && isNear(candidate, reference))
          .sort((a, b) => Number(b.explicit) - Number(a.explicit) || distance(a.box, reference.box) - distance(b.box, reference.box))[0];
        if (nearby) {
          usedQuantities.add(nearby.index);
          quantity = nearby.quantity;
          quantityBox = nearby.box;
        }
      }
      const foundQuantity = Number.isFinite(quantity);
      const fallbackQuantity = parsed.parts.find((part) => part.id === reference.id)?.quantity || 1;
      const amount = foundQuantity ? quantity : fallbackQuantity;
      if (foundQuantity) totals.set(reference.id, (totals.get(reference.id) || 0) + amount);
      if (foundQuantity) hasSpatialQuantity.add(reference.id);
      return [{ id: reference.id, quantity: amount, idBox: reference.box, quantityBox }];
    });
    return {
      parsed: {
        ...parsed,
        parts: parsed.parts.map((part) => hasSpatialQuantity.has(part.id)
          ? { ...part, quantity: totals.get(part.id) || part.quantity }
          : part),
      },
      associations,
    };
  }

  function missingParts(scanned, inventory) {
    const quantities = new Map();
    for (const item of inventory) {
      if (item.isSpare) continue;
      for (const id of new Set([item.id, ...(item.elementIds || [])].map(String))) {
        if (/^\d{6,}$/.test(id)) quantities.set(id, (quantities.get(id) || 0) + item.quantity);
      }
    }
    return scanned.flatMap(({ id, quantity, confidence }) => {
      const missing = quantity - (quantities.get(id) || 0);
      if (missing <= 0) return [];
      const part = { id, quantity: missing, scannedQuantity: quantity };
      if (Number.isFinite(confidence)) part.confidence = confidence;
      return [part];
    });
  }

  function oneEditAway(first, second) {
    if (first === second || Math.abs(first.length - second.length) > 1) return false;
    let firstIndex = 0;
    let secondIndex = 0;
    let edits = 0;
    while (firstIndex < first.length && secondIndex < second.length) {
      if (first[firstIndex] === second[secondIndex]) {
        firstIndex += 1;
        secondIndex += 1;
        continue;
      }
      edits += 1;
      if (edits > 1) return false;
      if (first.length === second.length) {
        firstIndex += 1;
        secondIndex += 1;
      } else if (first.length > second.length) {
        firstIndex += 1;
      } else {
        secondIndex += 1;
      }
    }
    if (firstIndex < first.length || secondIndex < second.length) edits += 1;
    return edits === 1;
  }

  function nearbyElementId(id, knownIds) {
    for (const knownId of knownIds) {
      if (knownId !== id && /^\d{6,}$/.test(knownId) && oneEditAway(id, knownId)) return knownId;
    }
    return null;
  }

  const api = { fromPaddleResult, parseElementIds, parseRows, associateQuantities, missingParts, oneEditAway, nearbyElementId };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BrickOcrParsing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

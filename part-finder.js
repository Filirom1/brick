(function register(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrickPartFinder = api;
})(globalThis, () => {
  const MAX_DIMENSION_DIFFERENCE = 1;
  const MAX_COLOR_DISTANCE = 120;
  const PLATE_HEIGHT_IN_STUDS = 0.4;

  function parseDimensions(name) {
    const text = String(name);
    const match = text.match(/\b(\d{1,2})\s*[x×]\s*(\d{1,2})(?:\s*[x×]\s*(?:(\d{1,2})\s+(\d)\/(\d)|(\d)\/(\d)|(\d{1,2})))?/i);
    if (!match) return null;
    const dimensions = [Number(match[1]), Number(match[2])];
    if (match[3] || match[6] || match[8]) {
      const wholeBricks = Number(match[3] || match[8] || 0);
      const numerator = Number(match[4] || match[6] || 0);
      const denominator = Number(match[5] || match[7] || 1);
      if (!denominator) return dimensions;
      dimensions.push(Math.round((wholeBricks + numerator / denominator) * 3));
    } else if (/\bBrick\b/i.test(text)) {
      dimensions.push(3);
    } else if (/\b(?:Plate|Tile)\b/i.test(text)) {
      dimensions.push(1);
    }
    return dimensions;
  }

  function colorKey(item) {
    if (item.colorId !== '' && item.colorId != null) return `id:${item.colorId}`;
    return item.color ? `name:${item.color.toLocaleLowerCase('en')}` : '';
  }

  function colorSpectrumOrder(colors) {
    const colorDetails = (rgb) => {
      const hex = String(rgb || '').replace(/^#/, '');
      if (!/^[\da-f]{6}$/i.test(hex)) return null;
      const channels = [0, 2, 4].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
      const [red, green, blue] = channels;
      const maximum = Math.max(red, green, blue);
      const minimum = Math.min(red, green, blue);
      const difference = maximum - minimum;
      let hue = 0;
      if (difference) {
        if (maximum === red) hue = 60 * (((green - blue) / difference) % 6);
        else if (maximum === green) hue = 60 * ((blue - red) / difference + 2);
        else hue = 60 * ((red - green) / difference + 4);
        if (hue < 0) hue += 360;
      }
      const lightness = (maximum + minimum) / 2;
      const saturation = difference ? difference / (1 - Math.abs(2 * lightness - 1)) : 0;
      return [saturation < 0.12 ? 1 : 0, hue, -saturation, lightness];
    };
    return [...colors].sort((a, b) => {
      const left = colorDetails(a.rgb);
      const right = colorDetails(b.rgb);
      if (!left || !right) {
        if (!left && right) return 1;
        if (left && !right) return -1;
        return String(a.name || a.value).localeCompare(String(b.name || b.value), 'en', { numeric: true });
      }
      for (let index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return left[index] - right[index];
      }
      return String(a.name || a.value).localeCompare(String(b.name || b.value), 'en', { numeric: true });
    });
  }

  function colorRange(values, start, end) {
    if (!values.length) return [];
    const toIndex = (value) => Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : 0;
    const first = Math.max(0, Math.min(values.length - 1, toIndex(start)));
    const last = Math.max(0, Math.min(values.length - 1, toIndex(end)));
    return values.slice(Math.min(first, last), Math.max(first, last) + 1);
  }

  function fitBlock(width, length, height, maxWidth, maxHeight, maxUnit) {
    const heightInStuds = height * PLATE_HEIGHT_IN_STUDS;
    const scale = Math.min(maxUnit, maxWidth / (width + length * 0.42), maxHeight / (heightInStuds + length * 0.28 + width * 0.16));
    return {
      width: width * scale,
      height: heightInStuds * scale,
      widthY: width * scale * 0.16,
      depthX: length * scale * 0.42,
      depthY: length * scale * 0.28,
    };
  }

  function valueToSlider(value, max = 99) {
    const upperBound = Math.max(1, Number(max) || 1);
    const bounded = Math.max(0, Math.min(upperBound, Number(value) || 0));
    if (bounded === 0) return 0;
    if (upperBound === 1) return 1;
    return 1 + Math.round(Math.log(bounded) / Math.log(upperBound) * 99);
  }

  function sliderToValue(position, max = 99) {
    const upperBound = Math.max(1, Number(max) || 1);
    const bounded = Math.max(0, Math.min(100, Number(position) || 0));
    if (bounded === 0) return 0;
    if (upperBound === 1) return 1;
    return Math.max(1, Math.min(upperBound, Math.round(Math.exp(Math.log(upperBound) * (bounded - 1) / 99))));
  }

  function dimensionLimits(items) {
    const limits = { width: 1, length: 1, height: 1 };
    for (const item of items) {
      const dimensions = parseDimensions(item.name);
      if (!dimensions) continue;
      const largestFootprintDimension = Math.max(dimensions[0], dimensions[1]);
      limits.width = Math.max(limits.width, largestFootprintDimension);
      limits.length = Math.max(limits.length, largestFootprintDimension);
      if (dimensions.length > 2) limits.height = Math.max(limits.height, dimensions[2]);
    }
    return limits;
  }

  function sizeBand(name) {
    const dimensions = parseDimensions(name);
    if (!dimensions) return null;
    const volume = dimensions[0] * dimensions[1] * (dimensions[2] || 3) / 3;
    let maxVolume = 1 / 3;
    for (const band of ['micro', 'tiny', 'small', 'medium', 'large', 'big']) {
      if (volume <= maxVolume) return band;
      maxVolume *= 2;
    }
    return 'huge';
  }

  function classifyPartName(name) {
    const text = String(name);
    const surface = /\b(?:tile|no studs?|smooth)\b/i.test(text)
      ? 'smooth'
      : /\bjumper\b|\bwith\s+(?:1|2|one|two)\s+studs?(?!\s+on\s+(?:\d+\s+)?sides?)\b/i.test(text)
        ? 'partial'
        : /\b(?:brick|plate)\b/i.test(text) && !/\btile\b/i.test(text)
          ? 'studs'
          : 'other';
    const geometry = /\b(?:panel|wall|window|door|fence)\b/i.test(text)
      ? 'panel'
      : /\bbracket\b/i.test(text)
        ? 'bracket'
        : /\b(?:slope|wedge|curved)\b/i.test(text)
          ? 'slope'
          : /\b(?:arch|bridge)\b/i.test(text)
            ? 'arch'
            : /\b(?:round|cylinder|cone|dish|dome)\b/i.test(text)
              ? 'round'
              : /\b(?:brick|plate|tile)\b/i.test(text)
                ? 'block'
                : 'other';
    const features = [];
    if (/\b(?:studs?\s+on\s+(?:(?:\d+|one|two|four)\s+)?sides?|vertical\s+studs?|side\s+studs?)\b/i.test(text)) features.push('snot');
    if (/\binverted\b/i.test(text)) features.push('inverted');
    if (/\b(?:technic|pin|axle|holes?)\b/i.test(text)) features.push('technic');
    if (/\b(?:clip|bar|handle|hinge|ball|socket|towball)\b/i.test(text)) features.push('articulated');
    if (/\b(?:hollow|open)\s+studs?\b/i.test(text)) features.push('hollow-stud');
    if (/\bsolid\s+studs?\b/i.test(text)) features.push('solid-stud');
    if (/\b(?:with\s+)?groove(?:d)?\b/i.test(text)) features.push('groove');
    return { surface, geometry, features };
  }

  function rgbDistance(left, right) {
    const a = String(left || '').replace(/^#/, ''), b = String(right || '').replace(/^#/, '');
    if (!/^[\da-f]{6}$/i.test(a) || !/^[\da-f]{6}$/i.test(b)) return Infinity;
    return Math.sqrt([0, 2, 4].reduce((sum, index) => {
      const difference = Number.parseInt(a.slice(index, index + 2), 16) - Number.parseInt(b.slice(index, index + 2), 16);
      return sum + difference * difference;
    }, 0));
  }

  function dimensionMatch(dimensions, query) {
    const constraints = [];
    if (query.width != null) constraints.push(['width', query.width]);
    if (query.length != null) constraints.push(['length', query.length]);
    if (query.height != null) constraints.push(['height', query.height]);
    if (!constraints.length) return { differences: [], total: 0 };
    if (!dimensions || dimensions.length < 2 || (query.height != null && dimensions.length < 3)) return null;

    const candidates = [[dimensions[0], dimensions[1]], [dimensions[1], dimensions[0]]].map(([width, length]) => {
      const actual = { width, length, height: dimensions[2] };
      return constraints.map(([key, target]) => Math.abs(actual[key] - target));
    });
    candidates.sort((a, b) => a.reduce((sum, value) => sum + value, 0) - b.reduce((sum, value) => sum + value, 0));
    return { differences: candidates[0], total: candidates[0].reduce((sum, value) => sum + value, 0) };
  }

  function findMatches(items, query, colorOptions) {
    const hasDimensions = ['width', 'length', 'height'].some((key) => query[key] != null);
    const hasColor = Boolean(query.colorKey);
    const hasFeatures = Boolean(query.surface || query.geometry || query.features?.length);
    if (!hasDimensions && !hasColor && !hasFeatures) return [];
    const selectedColor = colorOptions.get(query.colorKey);
    const matches = [];

    for (const item of items) {
      const classification = classifyPartName(item.name);
      if (query.surface && classification.surface !== query.surface) continue;
      if (query.geometry && classification.geometry !== query.geometry) continue;
      if (query.features?.some((feature) => !classification.features.includes(feature))) continue;
      const dimensions = dimensionMatch(parseDimensions(item.name), query);
      if (!dimensions) continue;
      const sameColor = hasColor && colorKey(item) === query.colorKey;
      const colorDifference = !hasColor || sameColor ? 0 : rgbDistance(item.colorRgb, selectedColor?.rgb);
      const exact = dimensions.total === 0 && (!hasColor || sameColor);
      const nearDimensions = dimensions.differences.every((difference) => difference <= MAX_DIMENSION_DIFFERENCE);
      const nearColor = colorDifference <= MAX_COLOR_DISTANCE;
      if (!hasDimensions && !hasColor) matches.push({ item, kind: 'facet', score: 0 });
      else if (exact) matches.push({ item, kind: 'exact', score: 0 });
      else if (nearDimensions && nearColor) {
        matches.push({
          item,
          kind: 'similar',
          score: dimensions.total + colorDifference / MAX_COLOR_DISTANCE,
        });
      }
    }

    return matches.sort((a, b) =>
      (a.kind === b.kind ? a.score - b.score : a.kind === 'exact' ? -1 : 1)
      || a.item.name.localeCompare(b.item.name, 'en'),
    );
  }

  return {
    parseDimensions,
    colorKey,
    colorSpectrumOrder,
    colorRange,
    rgbDistance,
    fitBlock,
    valueToSlider,
    sliderToValue,
    dimensionLimits,
    sizeBand,
    classifyPartName,
    findMatches,
  };
});

let servicePromise = null;
let serviceSetupMs = 0;
let serviceSetupReported = false;
let serviceBackend = null;
let serviceStageInstrumentationAvailable = false;
let activeStageTimings = null;
let queue = Promise.resolve();

function instrumentServiceStages(service) {
  const stages = [
    { name: 'detection', target: service.detector, timing: 'detMs' },
    { name: 'recognition', target: service.recognitor, timing: 'recMs' },
  ];
  for (const stage of stages) {
    if (typeof stage.target?.runLines !== 'function') return false;
  }
  for (const stage of stages) {
    const originalRunLines = stage.target.runLines.bind(stage.target);
    stage.target.runLines = async (...args) => {
      const currentTimings = activeStageTimings;
      const startedAt = performance.now();
      try {
        const result = await originalRunLines(...args);
        if (currentTimings && stage.name === 'detection') {
          currentTimings.boxesCount = Array.isArray(result) ? result.length : 0;
        }
        return result;
      } finally {
        if (currentTimings) currentTimings[stage.timing] += performance.now() - startedAt;
      }
    };
  }
  return true;
}

async function getService() {
  if (!servicePromise) {
    const setupStartedAt = performance.now();
    servicePromise = (async () => {
      const { PaddleOcrService, isWebGpuAvailable } = await import('https://esm.sh/ppu-paddle-ocr@6.12.0/web?bundle');
      const webGpuAvailable = await isWebGpuAvailable();
      const requestedProviders = webGpuAvailable ? ['webgpu', 'wasm'] : ['wasm'];
      const modelBackends = {
        detection: webGpuAvailable ? 'WebGPU requested; WASM fallback configured' : 'WASM',
        recognition: webGpuAvailable ? 'WebGPU requested; WASM fallback configured' : 'WASM',
      };
      const service = new PaddleOcrService({
        detection: { maxSideLength: 'auto' },
        recognition: {
          strategy: 'per-line',
          recBatchSize: 12,
          imageHeight: 48,
        },
        pageOrientation: { enabled: true },
        session: { executionProviders: requestedProviders },
        sessions: {
          detection: {
            onSessionFallback: () => {
              modelBackends.detection = 'WASM (session creation fallback)';
            },
          },
          recognition: {
            onSessionFallback: () => {
              modelBackends.recognition = 'WASM (session creation fallback)';
            },
          },
        },
      });
      await service.initialize();
      serviceBackend = modelBackends;
      serviceStageInstrumentationAvailable = instrumentServiceStages(service);
      serviceSetupMs = performance.now() - setupStartedAt;
      return service;
    })().catch((error) => {
      servicePromise = null;
      serviceSetupMs = 0;
      serviceBackend = null;
      serviceStageInstrumentationAvailable = false;
      throw error;
    });
  }
  return servicePromise;
}

async function recognize({ id, mode, image }) {
  const status = (message) => self.postMessage({ id, type: 'status', message });
  try {
    status('Loading PaddleOCR models. The first scan may take longer…');
    const service = await getService();
    const setupMs = serviceSetupReported ? 0 : serviceSetupMs;
    const operationStartedAt = performance.now();
    let result;
    let stageTimings = null;
    if (mode === 'orient') {
      status('Detecting page orientation with PaddleOCR…');
      const orientation = await service.orient(toOcrImageSource(image));
      result = orientation.confidence >= 0.6 ? orientation.rotation : null;
    } else {
      status('Reading photo with PaddleOCR…');
      stageTimings = { detMs: 0, recMs: 0, boxesCount: 0, instrumented: serviceStageInstrumentationAvailable };
      activeStageTimings = stageTimings;
      try {
        result = await service.recognize(toOcrImageSource(image), { noCache: true });
      } finally {
        activeStageTimings = null;
      }
    }
    serviceSetupReported = true;
    self.postMessage({
      id,
      type: 'result',
      result,
      timings: { modelSetupMs: setupMs, operationMs: performance.now() - operationStartedAt, backend: serviceBackend },
      diagnostics: {
        stages: stageTimings,
        crossOriginIsolated: self.crossOriginIsolated === true,
        hardwareConcurrency: self.navigator?.hardwareConcurrency ?? null,
      },
    });
  } catch (error) {
    self.postMessage({
      id,
      type: 'error',
      message: error instanceof Error ? error.message : 'PaddleOCR could not read the page.',
    });
  }
}

function toOcrImageSource(image) {
  if (!(image instanceof ImageBitmap)) return image;
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  if (!context) {
    image.close();
    throw new Error('Could not prepare the image for PaddleOCR.');
  }
  context.drawImage(image, 0, 0);
  image.close();
  return canvas;
}

self.addEventListener('message', ({ data }) => {
  queue = queue.then(() => recognize(data));
});

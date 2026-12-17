import { createWorker } from "tesseract.js";
import workerPath from "tesseract.js/dist/worker.min.js?url";
import corePath from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";

// public/ocr contains the Apache-2.0 LSTM models from @tesseract.js-data/{vie,eng} 1.0.0 (4.0.0_best_int).
const langPath = new URL(`${import.meta.env.BASE_URL}ocr/`, window.location.origin).href;

export function createAttachmentOcr(signal, onProgress) {
  let worker;
  let starting;
  let disposed = false;

  const dispose = () => {
    disposed = true;
    worker?.terminate();
  };
  signal.addEventListener("abort", dispose, { once: true });

  async function start(onError) {
    signal.throwIfAborted();
    const instance = await createWorker("vie+eng", 1, {
      workerPath,
      corePath,
      langPath,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: ({ status, progress }) => {
        if (status === "recognizing text") onProgress(progress);
      },
      errorHandler: onError,
    });
    if (disposed) {
      await instance.terminate();
      throw new DOMException("Đã dừng nhận dạng", "AbortError");
    }
    worker = instance;
    return worker;
  }

  return {
    async read(canvas) {
      signal.throwIfAborted();
      let onAbort;
      let timeout;
      try {
        const stopped = new Promise((_, reject) => {
          onAbort = () => reject(signal.reason);
          signal.addEventListener("abort", onAbort, { once: true });
          timeout = setTimeout(() => reject(new Error("OCR timed out")), 90000);
          starting ||= new Promise((resolve, rejectStart) => {
            start(rejectStart).then(resolve, rejectStart);
          });
        });
        const result = starting.then((instance) => instance.recognize(canvas));
        const { data } = await Promise.race([result, stopped]);
        return data.text;
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener("abort", onAbort);
      }
    },
    dispose() {
      signal.removeEventListener("abort", dispose);
      dispose();
    },
  };
}

import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;

const decoderAssets = new Map(Object.entries(import.meta.glob(
  "../../../node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/*.{bcmap,pfb,ttf,otf,wasm}",
  { eager: true, exhaustive: true, import: "default", query: "?url&no-inline" },
)).map(([path, url]) => [path.split("/").at(-1), url]));

class PdfDecoderData {
  async fetch({ filename }) {
    const url = decoderAssets.get(filename);
    if (!url) throw new Error("Không tìm thấy tài nguyên bộ đọc PDF.");
    const response = await fetch(url);
    if (!response.ok) throw new Error("Không tải được tài nguyên bộ đọc PDF.");
    return new Uint8Array(await response.arrayBuffer());
  }
}

export function openPdf(input) {
  return getDocument({
    ...input,
    enableXfa: false,
    isEvalSupported: false,
    BinaryDataFactory: PdfDecoderData,
    useWorkerFetch: false,
  });
}

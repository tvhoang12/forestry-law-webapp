import { ATTACHMENT_TEXT_LIMIT } from "./api/chatbotMessage";

export const ACCEPTED_ATTACHMENTS = ".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp";
export const CAMERA_IMAGE_TYPES = "image/jpeg,image/png,image/webp";
const imageTypes = new Set(["jpg", "jpeg", "png", "webp"]);
const imageMimeTypes = new Set(CAMERA_IMAGE_TYPES.split(","));
export const MAX_ATTACHMENT_SIZE = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 12;
const MAX_SCAN_PAGES = 3;
const MAX_IMAGE_EDGE = 2300;
const WORD_XML = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const DOCX_CONTENT = "word/document.xml";

export function isAttachmentImage(file) {
  return imageTypes.has(file.name.split(".").at(-1).toLowerCase()) || imageMimeTypes.has(file.type);
}

function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

async function imageCanvas(file) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.width, image.height));
    const canvas = createCanvas(image.width * scale, image.height * scale);
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    image.close();
  }
}

async function readDocx(file) {
  const { strFromU8, unzipSync } = await import("fflate");
  const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: ({ name, originalSize }) => name === DOCX_CONTENT && originalSize <= 4 * 1024 * 1024,
  });
  const main = parts[DOCX_CONTENT];
  if (!main) throw new Error("DOCX content unavailable");
  const xml = new DOMParser().parseFromString(strFromU8(main), "application/xml");
  return Array.from(xml.getElementsByTagNameNS(WORD_XML, "p"), (paragraph) => (
    Array.from(paragraph.getElementsByTagNameNS(WORD_XML, "t"), (node) => node.textContent).join("")
  )).filter(Boolean).join("\n");
}

async function readPdf(file, readImage, signal, update) {
  const { openPdf } = await import("../documents/pdfRuntime");
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = openPdf({ data });
  const stop = () => task.destroy().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });

  try {
    const pdf = await task.promise;
    const total = Math.min(pdf.numPages, MAX_PDF_PAGES);
    const pages = [];
    let scanned = 0;
    let length = 0;
    let partial = total < pdf.numPages;
    for (let number = 1; number <= total; number++) {
      signal.throwIfAborted();
      update(`Đang đọc trang ${number}/${total}…`);
      const page = await pdf.getPage(number);
      try {
        const content = await page.getTextContent();
        let text = content.items.map((item) => item.str ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim();
        if (text.replace(/\s/g, "").length < 35 && scanned < MAX_SCAN_PAGES) {
          scanned++;
          try {
            const original = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: Math.min(3, MAX_IMAGE_EDGE / Math.max(original.width, original.height)) });
            const canvas = createCanvas(viewport.width, viewport.height);
            await page.render({ canvas, viewport }).promise;
            const recognized = (await readImage(canvas)).trim();
            if (recognized.length > text.length) text = recognized;
          } catch (error) {
            if (signal.aborted) throw error;
            partial = true;
          }
        } else if (text.replace(/\s/g, "").length < 35) {
          partial = true;
        }
        if (text) {
          pages.push(pdf.numPages > 1 ? `Trang ${number}\n${text}` : text);
          length += pages.at(-1).length + 2;
        }
        if (length >= ATTACHMENT_TEXT_LIMIT && number < total) {
          partial = true;
          break;
        }
      } finally {
        page.cleanup();
      }
    }
    return { text: pages.join("\n\n"), partial };
  } finally {
    signal.removeEventListener("abort", stop);
    await stop();
  }
}

export async function readAttachment(file, signal, update) {
  const extension = file.name.split(".").at(-1).toLowerCase();
  const isImage = isAttachmentImage(file);
  if (!isImage && !["pdf", "docx", "txt"].includes(extension)) {
    throw new Error("Chọn tệp PDF, DOCX, TXT hoặc ảnh JPG, PNG, WebP.");
  }
  if (!file.size || file.size > MAX_ATTACHMENT_SIZE) throw new Error("Chọn tệp có nội dung và dung lượng tối đa 20 MB.");

  let ocr;
  async function readImage(canvas) {
    update("Đang nhận dạng chữ…");
    const { createAttachmentOcr } = await import("./attachmentOcr");
    signal.throwIfAborted();
    ocr ||= createAttachmentOcr(signal, (progress) => update(`Đang nhận dạng chữ · ${Math.round(progress * 100)}%`));
    return ocr.read(canvas);
  }

  try {
    let result;
    if (isImage) result = { text: await readImage(await imageCanvas(file)) };
    else if (extension === "pdf") result = await readPdf(file, readImage, signal, update);
    else if (extension === "docx") result = { text: await readDocx(file) };
    else result = { text: await file.slice(0, 128 * 1024).text(), partial: file.size > 128 * 1024 };
    signal.throwIfAborted();
    const text = result.text.replace(/\r\n?/g, "\n").trim();
    if (!text) throw new Error("Không tìm thấy chữ trong tệp.");
    return { text: text.slice(0, ATTACHMENT_TEXT_LIMIT).trimEnd(), partial: result.partial || text.length > ATTACHMENT_TEXT_LIMIT };
  } finally {
    ocr?.dispose();
  }
}

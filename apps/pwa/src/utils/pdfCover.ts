/**
 * Reads a PDF in the browser: its page count and the first page as a JPEG cover
 * (NEO-261). pdf.js is loaded on first use, so it stays out of the main bundle.
 */
export interface PdfPreview {
  slides: number;
  /** First page as JPEG, 16:9 friendly width; null when the page could not be drawn. */
  cover: Blob | null;
}

const COVER_WIDTH = 960;
const COVER_QUALITY = 0.82;

export async function readPdfPreview(file: File): Promise<PdfPreview> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const slides = doc.numPages;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: COVER_WIDTH / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext("2d");
    if (!ctx) return { slides, cover: null };
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    const cover = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", COVER_QUALITY));
    return { slides, cover };
  } finally {
    void doc.destroy();
  }
}

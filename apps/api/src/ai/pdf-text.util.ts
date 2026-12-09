import type { Readable } from "node:stream";
import { extractText } from "unpdf";

export const DEFAULT_MAX_PDF_BYTES = 6 * 1024 * 1024;
export const DEFAULT_MAX_PDF_CHARS = 12_000;
export const DEFAULT_PDF_READ_TIMEOUT_MS = 15_000;

export async function streamToBuffer(
  stream: Readable,
  maxBytes = DEFAULT_MAX_PDF_BYTES,
  timeoutMs = DEFAULT_PDF_READ_TIMEOUT_MS,
): Promise<Buffer> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;

  const readPromise = (async () => {
    const chunks: Buffer[] = [];
    let total = 0;

    for await (const chunk of stream) {
      if (timedOut) break;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > maxBytes) {
        throw new Error(`PDF stream exceeds max size (${maxBytes} bytes).`);
      }
      chunks.push(buf);
    }

    return Buffer.concat(chunks);
  })();

  if (!(timeoutMs > 0)) {
    return readPromise;
  }

  readPromise.catch(() => {});

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      if (typeof stream.destroy === "function") {
        stream.destroy();
      }
      reject(new Error(`PDF stream read timed out after ${timeoutMs}ms.`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([readPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface PdfTextExtractionResult {
  text: string;
  truncated: boolean;
  rawLength: number;
}

export async function extractPdfTextFromBuffer(
  buffer: Buffer,
  maxChars = DEFAULT_MAX_PDF_CHARS,
  timeoutMs = DEFAULT_PDF_READ_TIMEOUT_MS,
): Promise<PdfTextExtractionResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const extractPromise = extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    extractPromise.catch(() => {});

    const result =
      timeoutMs > 0
        ? await Promise.race([
            extractPromise,
            new Promise<never>((_, reject) => {
              timer = setTimeout(
                () => reject(new Error("PDF text extraction timed out.")),
                timeoutMs,
              );
            }),
          ])
        : await extractPromise;
    const rawText = Array.isArray(result.text)
      ? result.text.join("\n")
      : (result.text ?? "");
    const normalized = rawText
      .replace(/\r\n/g, "\n")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (normalized.length > maxChars) {
      return {
        text: normalized.slice(0, maxChars),
        truncated: true,
        rawLength: normalized.length,
      };
    }

    return {
      text: normalized,
      truncated: false,
      rawLength: normalized.length,
    };
  } catch {
    return {
      text: "",
      truncated: false,
      rawLength: 0,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

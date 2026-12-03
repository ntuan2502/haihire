import { extractPlainTextFromHtml } from "@haihire/shared";

export function stripHtmlTags(html: string): string {
  return extractPlainTextFromHtml(html);
}

export function parseJsonPayload(raw: string): unknown {
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const objStart = cleaned.indexOf("{");
    const objEnd = cleaned.lastIndexOf("}");
    if (objStart !== -1 && objEnd > objStart) {
      return JSON.parse(cleaned.slice(objStart, objEnd + 1));
    }
    throw new Error("Invalid JSON");
  }
}

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/i18n/config";

export type LegalDocumentSlug = "privacy" | "terms";
export type LegalLocale = SupportedLocale;

export type LegalInlineSegment =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "code"; text: string };

export type LegalBlock =
  | { type: "paragraph"; segments: LegalInlineSegment[] }
  | { type: "list"; items: LegalInlineSegment[][] };

export interface LegalSection {
  id: string;
  heading: string;
  blocks: LegalBlock[];
}

export interface ParsedLegalDocument {
  slug: LegalDocumentSlug;
  locale: LegalLocale;
  version: string;
  effectiveDate: string;
  title: string;
  summary: string;
  sections: LegalSection[];
}

export type BilingualLegalDocument = Record<LegalLocale, ParsedLegalDocument>;

export function parseInlineSegments(text: string): LegalInlineSegment[] {
  const segments: LegalInlineSegment[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: "text",
        text: text.slice(lastIndex, match.index),
      });
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      segments.push({ type: "strong", text: token.slice(2, -2) });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      segments.push({ type: "code", text: token.slice(1, -1) });
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", text: text.slice(lastIndex) });
  }

  return segments;
}

function parseFrontmatter(raw: string): {
  meta: Record<string, string>;
  body: string;
} {
  const normalized = raw.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized };
  }

  const meta: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const kv = line.match(/^([a-zA-Z0-9_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const rawVal = kv[2].trim();
    const unquoted =
      (rawVal.startsWith('"') && rawVal.endsWith('"')) ||
      (rawVal.startsWith("'") && rawVal.endsWith("'"))
        ? rawVal.slice(1, -1)
        : rawVal;
    meta[kv[1]] = unquoted;
  }

  return { meta, body: match[2] };
}

function parseBlocks(lines: string[]): LegalBlock[] {
  const blocks: LegalBlock[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    blocks.push({
      type: "paragraph",
      segments: parseInlineSegments(paragraphLines.join(" ").trim()),
    });
    paragraphLines = [];
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({
      type: "list",
      items: listItems.map((item) => parseInlineSegments(item)),
    });
    listItems = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    if (trimmed.startsWith("- ")) {
      flushParagraph();
      listItems.push(trimmed.slice(2).trim());
      continue;
    }

    if (listItems.length > 0) {
      listItems[listItems.length - 1] =
        `${listItems[listItems.length - 1]} ${trimmed}`;
    } else {
      paragraphLines.push(trimmed);
    }
  }

  flushParagraph();
  flushList();

  return blocks;
}

export function parseLegalMarkdown(
  raw: string,
  slug: LegalDocumentSlug,
  locale: LegalLocale,
): ParsedLegalDocument {
  const { meta, body } = parseFrontmatter(raw);
  const lines = body.split("\n");

  const sections: LegalSection[] = [];
  let currentHeading: string | null = null;
  let currentLines: string[] = [];

  const flushSection = () => {
    if (!currentHeading) return;
    sections.push({
      id: `section-${sections.length + 1}`,
      heading: currentHeading,
      blocks: parseBlocks(currentLines),
    });
    currentHeading = null;
    currentLines = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^##\s+(.+)$/);
    if (headingMatch) {
      flushSection();
      currentHeading = headingMatch[1].trim();
      continue;
    }
    if (currentHeading) {
      currentLines.push(line);
    }
  }
  flushSection();

  return {
    slug,
    locale,
    version: meta.version || "1.0",
    effectiveDate: meta.effectiveDate || "",
    title: meta.title || slug,
    summary: meta.summary || "",
    sections,
  };
}

function readLegalMarkdownFile(
  slug: LegalDocumentSlug,
  locale: LegalLocale,
): string {
  const filename = `${slug}.${locale}.md`;
  const appLocalPath = path.join(
    process.cwd(),
    "src",
    "content",
    "legal",
    filename,
  );
  if (existsSync(/*turbopackIgnore: true*/ appLocalPath)) {
    return readFileSync(/*turbopackIgnore: true*/ appLocalPath, "utf-8");
  }
  const monorepoPath = path.join(
    process.cwd(),
    "apps",
    "web",
    "src",
    "content",
    "legal",
    filename,
  );
  if (existsSync(/*turbopackIgnore: true*/ monorepoPath)) {
    return readFileSync(/*turbopackIgnore: true*/ monorepoPath, "utf-8");
  }
  throw new Error(
    `Unable to locate legal document ${filename} from ${process.cwd()}`,
  );
}

export function loadLegalDocument(
  slug: LegalDocumentSlug,
  readFile: (
    slug: LegalDocumentSlug,
    locale: LegalLocale,
  ) => string = readLegalMarkdownFile,
): BilingualLegalDocument {
  const locales = Object.keys(SUPPORTED_LOCALES) as LegalLocale[];
  const result = {} as BilingualLegalDocument;

  for (const locale of locales) {
    const raw = readFile(slug, locale);
    const parsed = parseLegalMarkdown(raw, slug, locale);

    if (parsed.sections.length === 0) {
      throw new Error(
        `Legal document ${slug}.${locale}.md contains no sections`,
      );
    }

    const emptySection = parsed.sections.find(
      (section) => section.blocks.length === 0,
    );
    if (emptySection) {
      throw new Error(
        `Legal document ${slug}.${locale}.md has empty section "${emptySection.heading}"`,
      );
    }

    result[locale] = parsed;
  }

  return result;
}

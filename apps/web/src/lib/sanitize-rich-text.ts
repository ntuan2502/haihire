import {
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
} from "@haihire/shared";

const ALLOWED_TAGS = new Set<string>(RICH_TEXT_ALLOWED_TAGS);
const ALLOWED_SCHEMES = new Set<string>(RICH_TEXT_ALLOWED_SCHEMES);

const VOID_TAGS = new Set(["br"]);

const FOREIGN_VOID_CAPABLE_TAGS = new Set(["svg", "math"]);

const DROP_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "noscript",
  "template",
  "textarea",
  "title",
  "xmp",
  "noembed",
  "noframes",
  "svg",
  "math",
]);

const AUTO_CLOSE_SAME_GROUP: Record<string, Set<string>> = {
  a: new Set(["a"]),
  p: new Set(["p"]),
  h2: new Set(["h2", "h3", "p"]),
  h3: new Set(["h2", "h3", "p"]),
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00a0",
  colon: ":",
  tab: "\t",
  newline: "\n",
};

const VALID_ENTITY_PREFIX =
  /^&(?:[a-zA-Z][a-zA-Z0-9]{1,31}|#\d{1,7}|#x[0-9a-fA-F]{1,6});/;

function decodeHtmlEntitiesOnce(raw: string): string {
  return raw.replace(
    /&(#x[0-9a-fA-F]+;?|#\d+;?|[a-zA-Z]+;?)/g,
    (match, body: string) => {
      const cleanBody = body.endsWith(";") ? body.slice(0, -1) : body;
      if (cleanBody.startsWith("#x") || cleanBody.startsWith("#X")) {
        const cp = Number.parseInt(cleanBody.slice(2), 16);
        if (
          Number.isFinite(cp) &&
          cp > 0 &&
          cp <= 0x10ffff &&
          !(cp >= 0xd800 && cp <= 0xdfff)
        ) {
          return String.fromCodePoint(cp);
        }
        return "";
      }
      if (cleanBody.startsWith("#")) {
        const cp = Number.parseInt(cleanBody.slice(1), 10);
        if (
          Number.isFinite(cp) &&
          cp > 0 &&
          cp <= 0x10ffff &&
          !(cp >= 0xd800 && cp <= 0xdfff)
        ) {
          return String.fromCodePoint(cp);
        }
        return "";
      }
      if (body.endsWith(";")) {
        const mapped = NAMED_ENTITIES[cleanBody.toLowerCase()];
        if (mapped !== undefined) return mapped;
      }
      return match;
    },
  );
}

function escapeTextNode(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "<") {
      out += "&lt;";
    } else if (ch === ">") {
      out += "&gt;";
    } else if (ch === "&") {
      out += VALID_ENTITY_PREFIX.test(text.slice(i)) ? "&" : "&amp;";
    } else {
      out += ch;
    }
  }
  return out;
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sanitizeLinkHref(rawAttr: string): string | null {
  const decoded = decodeHtmlEntitiesOnce(rawAttr).trim();
  if (!decoded) return null;

  // Strip ASCII whitespace & control characters just like HTML URL parsers before scheme detection
  const schemeProbe = decoded.replace(/[\u0000-\u0020\u007F-\u009F]/g, "");
  if (
    !schemeProbe ||
    schemeProbe.startsWith("//") ||
    schemeProbe.startsWith("/\\") ||
    schemeProbe.startsWith("\\")
  ) {
    return null;
  }

  // Strip embedded C0/C1 control characters from final href value
  const cleaned = decoded.replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  const beforeDelimiter = /^([^/?#]+)/.exec(schemeProbe)?.[1] ?? "";
  if (beforeDelimiter.includes(":")) {
    const scheme = beforeDelimiter.split(":")[0].toLowerCase();
    if (!ALLOWED_SCHEMES.has(scheme)) {
      return null;
    }
    return cleaned;
  }

  if (schemeProbe.startsWith("/") || schemeProbe.startsWith("#")) {
    return cleaned;
  }

  return null;
}

function parseAttributes(attrSource: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  let i = 0;
  const len = attrSource.length;

  while (i < len) {
    while (i < len && /[\s/]/.test(attrSource[i])) i++;
    if (i >= len) break;

    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(attrSource[i])) i++;
    if (i === nameStart) {
      i++;
      continue;
    }
    const name = attrSource.slice(nameStart, i).toLowerCase();

    while (i < len && /\s/.test(attrSource[i])) i++;
    let value = "";
    if (i < len && attrSource[i] === "=") {
      i++;
      while (i < len && /\s/.test(attrSource[i])) i++;
      if (i < len && (attrSource[i] === '"' || attrSource[i] === "'")) {
        const quote = attrSource[i];
        i++;
        const valStart = i;
        while (i < len && attrSource[i] !== quote) i++;
        value = attrSource.slice(valStart, i);
        if (i < len && attrSource[i] === quote) i++;
      } else {
        const valStart = i;
        while (i < len && !/[\s>]/.test(attrSource[i])) i++;
        value = attrSource.slice(valStart, i);
      }
    }

    if (name && !(name in attrs)) {
      attrs[name] = value;
    }
  }

  return attrs;
}

function findTagCloseIndex(html: string, start: number): number {
  let quote: '"' | "'" | null = null;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

function findDropTagEnd(html: string, from: number, dropTag: string): number {
  const lower = html.toLowerCase();
  const needle = `</${dropTag}`;
  let searchFrom = from;
  while (searchFrom < lower.length) {
    const idx = lower.indexOf(needle, searchFrom);
    if (idx === -1) return html.length;
    const afterName = idx + needle.length;
    const nextCh = lower[afterName];
    if (nextCh !== undefined && !/[\s/>]/.test(nextCh)) {
      searchFrom = afterName;
      continue;
    }
    const closeGt = html.indexOf(">", afterName);
    return closeGt === -1 ? html.length : closeGt + 1;
  }
  return html.length;
}

/**
 * Deterministic, universal allowlist HTML sanitizer shared identically across
 * Next.js SSR (`typeof window === "undefined"`) and browser hydration.
 */
export function sanitizeRichTextHtml(input: string): string {
  if (!input) return "";

  const html = input.replace(/\u0000/g, "");
  let out = "";
  const openStack: string[] = [];
  let i = 0;

  while (i < html.length) {
    if (html[i] !== "<") {
      const nextLt = html.indexOf("<", i);
      const textChunk = nextLt === -1 ? html.slice(i) : html.slice(i, nextLt);
      out += escapeTextNode(textChunk);
      i = nextLt === -1 ? html.length : nextLt;
      continue;
    }

    // HTML comments
    if (html.startsWith("<!--", i)) {
      const endComment = html.indexOf("-->", i + 4);
      i = endComment === -1 ? html.length : endComment + 3;
      continue;
    }

    // Declarations / processing instructions
    if (html[i + 1] === "!" || html[i + 1] === "?") {
      const endDecl = html.indexOf(">", i + 2);
      i = endDecl === -1 ? html.length : endDecl + 1;
      continue;
    }

    // Closing tags
    if (html[i + 1] === "/") {
      const nameMatch = /^<\/([A-Za-z][A-Za-z0-9:-]*)/.exec(html.slice(i));
      if (!nameMatch) {
        out += "&lt;";
        i++;
        continue;
      }
      const closeTagEnd = findTagCloseIndex(html, i + nameMatch[0].length);
      i = closeTagEnd === -1 ? html.length : closeTagEnd + 1;

      const closeTag = nameMatch[1].toLowerCase();
      if (ALLOWED_TAGS.has(closeTag) && !VOID_TAGS.has(closeTag)) {
        const stackIdx = openStack.lastIndexOf(closeTag);
        if (stackIdx !== -1) {
          while (openStack.length > stackIdx) {
            const popped = openStack.pop()!;
            out += `</${popped}>`;
          }
        }
      }
      continue;
    }

    // Opening tags
    const openMatch = /^<([A-Za-z][A-Za-z0-9:-]*)/.exec(html.slice(i));
    if (!openMatch) {
      out += "&lt;";
      i++;
      continue;
    }

    const tagName = openMatch[1].toLowerCase();
    const afterNameIdx = i + openMatch[0].length;
    const boundaryChar = html[afterNameIdx];
    if (boundaryChar !== undefined && !/[\s/>]/.test(boundaryChar)) {
      out += "&lt;";
      i++;
      continue;
    }

    const closeIdx = findTagCloseIndex(html, afterNameIdx);
    if (closeIdx === -1) {
      // Unclosed tag at EOF: drop unsafe incomplete markup rather than rendering unclosed raw tags
      break;
    }

    const rawTagContent = html.slice(afterNameIdx, closeIdx);
    const isSelfClosing = rawTagContent.trimEnd().endsWith("/");
    i = closeIdx + 1;

    if (DROP_CONTENT_TAGS.has(tagName)) {
      if (!(FOREIGN_VOID_CAPABLE_TAGS.has(tagName) && isSelfClosing)) {
        i = findDropTagEnd(html, i, tagName);
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tagName)) {
      continue;
    }

    if (VOID_TAGS.has(tagName)) {
      out += `<${tagName}>`;
      continue;
    }

    const autoCloseTargets = AUTO_CLOSE_SAME_GROUP[tagName];
    if (autoCloseTargets) {
      while (
        openStack.length > 0 &&
        autoCloseTargets.has(openStack[openStack.length - 1])
      ) {
        const closed = openStack.pop()!;
        out += `</${closed}>`;
      }
    }

    if (openStack.length >= 64) {
      continue;
    }

    if (tagName === "a") {
      const attrs = parseAttributes(
        isSelfClosing ? rawTagContent.replace(/\/\s*$/, "") : rawTagContent,
      );
      const safeHref = attrs.href ? sanitizeLinkHref(attrs.href) : null;
      if (safeHref) {
        out += `<a href="${escapeAttrValue(safeHref)}" target="_blank" rel="noopener noreferrer nofollow">`;
      } else {
        out += "<a>";
      }
    } else {
      out += `<${tagName}>`;
    }

    if (isSelfClosing) {
      out += `</${tagName}>`;
    } else {
      openStack.push(tagName);
    }
  }

  while (openStack.length > 0) {
    out += `</${openStack.pop()!}>`;
  }

  return out;
}

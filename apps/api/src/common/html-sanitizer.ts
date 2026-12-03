import {
  RICH_TEXT_ALLOWED_SCHEMES,
  RICH_TEXT_ALLOWED_TAGS,
} from "@haihire/shared";
import sanitizeHtml from "sanitize-html";

/**
 * Sanitizes rich-text HTML authored via WYSIWYG before storing in PostgreSQL
 * to prevent Stored XSS while preserving structural formatting.
 */
export function sanitizeRichTextHtml(input: string): string {
  if (!input) return "";

  return sanitizeHtml(input, {
    allowedTags: [...RICH_TEXT_ALLOWED_TAGS],
    allowedAttributes: {
      a: ["href", "target", "rel"],
    },
    allowedSchemes: [...RICH_TEXT_ALLOWED_SCHEMES],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        if (!attribs.href) {
          return { tagName, attribs: {} as Record<string, string> };
        }
        return {
          tagName,
          attribs: {
            href: attribs.href,
            target: "_blank",
            rel: "noopener noreferrer nofollow",
          },
        };
      },
    },
  });
}

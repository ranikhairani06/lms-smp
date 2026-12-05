import DOMPurify from "dompurify";

const HTML_TAG_PATTERN = /<\/?(?:p|br|strong|b|em|i|u|s|ul|ol|li|h[1-6]|blockquote|table|thead|tbody|tfoot|tr|th|td|div|span|hr)\b[^>]*>/i;

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "hr",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "colgroup",
  "col",
];

const ALLOWED_ATTR = ["colspan", "rowspan"];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isHtmlContent(value: string | null | undefined): boolean {
  if (!value) return false;
  return HTML_TAG_PATTERN.test(value);
}

/**
 * Converts plain text (legacy materials) into clean HTML paragraphs,
 * while passing existing HTML through unchanged.
 */
export function normalizeMaterialContentToHtml(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  if (isHtmlContent(raw)) return raw;

  return raw
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

/**
 * Sanitizes HTML so only safe formatting tags (bold, italic, underline, lists, tables, etc.) remain.
 */
export function sanitizeMaterialHtml(html: string | null | undefined): string {
  const normalized = normalizeMaterialContentToHtml(html);
  if (!normalized) return "";

  if (typeof window === "undefined") {
    return normalized
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
      .replace(/\son\w+="[^"]*"/gi, "")
      .replace(/\son\w+='[^']*'/gi, "");
  }

  return DOMPurify.sanitize(normalized, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
}

/**
 * Extracts clean plain text from HTML (or plain text) for word counts, empty checks, and previews.
 */
export function extractPlainText(value: string | null | undefined): string {
  const raw = value ?? "";
  if (!raw.trim()) return "";

  const text = raw
    .replace(/<\/(?:p|div|li|tr|h[1-6]|blockquote)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

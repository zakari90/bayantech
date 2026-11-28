const CONTROL_CHARS_SINGLELINE = /[\u0000-\u001F\u007F]/g;
const CONTROL_CHARS_MULTILINE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAGS = /<[^>]*>/g;

/**
 * Strip HTML tags and control characters from user-supplied text.
 */
export function sanitizeText(
  value: string,
  options: { multiline?: boolean; maxLength?: number } = {},
): string {
  const { multiline = false, maxLength } = options;

  let cleaned = value
    .replace(HTML_TAGS, "")
    .replace(multiline ? CONTROL_CHARS_MULTILINE : CONTROL_CHARS_SINGLELINE, " ");

  if (multiline) {
    cleaned = cleaned.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ");
  } else {
    cleaned = cleaned.replace(/\s+/g, " ");
  }

  cleaned = cleaned.trim();

  if (typeof maxLength === "number" && maxLength > 0) {
    cleaned = cleaned.slice(0, maxLength);
  }

  return cleaned;
}

/**
 * Normalize and clean an email address.
 */
export function sanitizeEmail(value: string): string {
  return value
    .replace(CONTROL_CHARS_SINGLELINE, "")
    .trim()
    .toLowerCase()
    .slice(0, 254);
}

/**
 * Clean a phone number while keeping standard formatting characters.
 */
export function sanitizePhone(value: string): string {
  return value
    .replace(/[^\d+\-()\s]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 30);
}

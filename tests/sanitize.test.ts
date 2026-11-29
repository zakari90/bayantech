import { describe, expect, it } from "vitest";
import { sanitizeEmail, sanitizePhone, sanitizeText } from "@/lib/sanitize";

describe("sanitize helpers", () => {
  it("strips HTML tags and collapses whitespace in single-line text", () => {
    const input = '  <b>Hello</b>   <script>alert(1)</script>\n\tworld  ';
    expect(sanitizeText(input)).toBe("Hello alert(1) world");
  });

  it("preserves newlines when multiline is true and strips control chars", () => {
    const input = "Line 1\r\nLine 2\u0000\u0007   end";
    expect(sanitizeText(input, { multiline: true })).toBe("Line 1\nLine 2 end");
  });

  it("enforces maxLength after cleaning", () => {
    expect(sanitizeText("<b>abcdef</b>", { maxLength: 4 })).toBe("abcd");
  });

  it("normalizes and lowercases emails", () => {
    expect(sanitizeEmail("  User.Name@Example.COM\u0000 ")).toBe(
      "user.name@example.com",
    );
  });

  it("strips invalid characters from phone numbers", () => {
    expect(sanitizePhone(" +212 612-345-678 <script> ")).toBe("+212 612-345-678");
  });
});

export type PayloadType = "json" | "xml";

function formatXml(xml: string): string {
  const normalized = xml.replace(/>\s*</g, "><").trim();
  const lines = normalized
    .replace(/(>)(<)(\/*)/g, "$1\n$2$3")
    .split("\n")
    .filter(Boolean);

  let indent = 0;
  return lines
    .map((line) => {
      if (line.match(/^<\//)) {
        indent = Math.max(indent - 1, 0);
      }

      const formatted = `${"  ".repeat(indent)}${line}`;
      const opens = (line.match(/<[^!?/][^>]*>/g) || []).length;
      const closes = (line.match(/<\//g) || []).length;
      const selfClosing = (line.match(/\/>/g) || []).length;
      indent = Math.max(indent + opens - closes - selfClosing, 0);
      return formatted;
    })
    .join("\n");
}

export function validateAndFormat(
  payload: string,
  payloadType: PayloadType,
): { valid: boolean; formatted?: string; error?: string } {
  if (!payload.trim()) {
    return { valid: false, error: "Payload is empty." };
  }

  if (payloadType === "json") {
    try {
      const parsed = JSON.parse(payload);
      return {
        valid: true,
        formatted: JSON.stringify(parsed, null, 2),
      };
    } catch (error) {
      return {
        valid: false,
        error:
          error instanceof Error
            ? `Invalid JSON: ${error.message}`
            : "Invalid JSON payload.",
      };
    }
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(payload, "application/xml");
    const parseError = doc.querySelector("parsererror");

    if (parseError) {
      return {
        valid: false,
        error: `Invalid XML: ${parseError.textContent || "Malformed XML."}`,
      };
    }

    const serialized = new XMLSerializer().serializeToString(doc);
    return { valid: true, formatted: formatXml(serialized) };
  } catch (error) {
    return {
      valid: false,
      error:
        error instanceof Error
          ? `Invalid XML: ${error.message}`
          : "Invalid XML payload.",
    };
  }
}

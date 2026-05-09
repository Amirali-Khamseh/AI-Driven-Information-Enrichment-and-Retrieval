import { describe, it, expect, vi, beforeEach } from "vitest";
import { consolidationService } from "@/services/consolidationService";

const { generateContentMock, getGeminiClientMock } = vi.hoisted(() => {
  const generateContentMock = vi.fn();
  const getGeminiClientMock = vi.fn(() => ({
    models: {
      generateContent: generateContentMock,
    },
  }));

  return { generateContentMock, getGeminiClientMock };
});

vi.mock("@/utils/GeminiClient", () => ({
  getGeminiClient: getGeminiClientMock,
}));

describe("Complementary service scenarios (C)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function logScenario(label: string, input: unknown, output?: unknown) {
    console.log(
      `\n=== ${label} INPUT ===\n`,
      typeof input === "string" ? input : JSON.stringify(input, null, 2),
    );
    if (output !== undefined) {
      console.log(
        `\n=== ${label} OUTPUT ===\n`,
        JSON.stringify(output, null, 2),
      );
    }
  }

  it("C1 – Rejects empty requests before calling Gemini", async () => {
    const input = null;

    logScenario("C1", input);

    await expect(consolidationService(input)).rejects.toThrow(
      "Consolidation failed: reqBody is required!",
    );
    expect(getGeminiClientMock).not.toHaveBeenCalled();
  });

  it("C2 – Surfaces invalid JSON responses from Gemini", async () => {
    const input = {
      title: "Fault Injection Course",
      description: "Used to verify JSON parsing failures.",
    };

    generateContentMock.mockResolvedValueOnce({
      text: "{ not valid json",
    });

    logScenario("C2", input);

    await expect(consolidationService(input)).rejects.toThrow(
      "Consolidation failed:",
    );

    expect(generateContentMock).toHaveBeenCalledTimes(1);
  });

  it("C3 – Surfaces schema-mismatch responses from Gemini", async () => {
    const input = {
      title: "Schema Mismatch Drill",
      description: "Used to verify schema validation failures.",
    };

    generateContentMock.mockResolvedValueOnce({
      text: JSON.stringify({
        title: "Schema Mismatch Drill",
      }),
    });

    logScenario("C3", input);

    await expect(consolidationService(input)).rejects.toThrow(
      "Consolidation failed: Incompatible type: response data does not match schema",
    );

    expect(generateContentMock).toHaveBeenCalledTimes(1);
  });
});

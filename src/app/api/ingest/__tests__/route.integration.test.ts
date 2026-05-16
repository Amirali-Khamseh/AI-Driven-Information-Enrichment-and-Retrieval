import { describe, it, expect, beforeEach, vi } from "vitest";
import { consolidationService } from "@/services/consolidationService";
import * as adminAuth from "@/lib/adminAuth";

vi.mock("@/lib/adminAuth", () => ({
  extractBearerToken: vi.fn(),
  isValidAdminToken: vi.fn(),
}));

vi.mock("@/lib/db-init", () => ({
  ensureDatabaseInitialized: vi.fn().mockResolvedValue(true),
}));

describe("Integration service / consolidationService (Real LLM Calls)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (adminAuth.isValidAdminToken as any).mockReturnValue(true);
  });

  function expectValidUnifiedRecord(
    data: any,
    expectCustomFields: boolean = false,
  ) {
    expect(data).toBeDefined();
    expect(data.title).toBeTypeOf("string");
    expect(data.description).toBeTypeOf("string");
    expect(data.language).toBeTypeOf("string");
    expect(data.topicDomain).toBeTypeOf("string");
    expect(data.contentLanguage).toBeTypeOf("string");
    expect(data.geographicScope).toBeTypeOf("string");
    expect(data.contextualScope).toBeTypeOf("string");

    if (expectCustomFields) {
      expect(data.customMetaDataField).toBeDefined();
      expect(Array.isArray(data.customMetaDataField)).toBe(true);
      expect(data.customMetaDataField.length).toBeGreaterThan(0);
    } else {
      expect(data.customMetaDataField).toBeUndefined();
    }
  }

  async function runScenario(
    label: string,
    input: unknown,
    expectCustomFields: boolean = false,
  ) {
    console.log(
      `\n=== ${label} INPUT ===\n`,
      typeof input === "string" ? input : JSON.stringify(input, null, 2),
    );

    const result = await consolidationService(input);

    console.log(`\n=== ${label} OUTPUT ===\n`, JSON.stringify(result, null, 2));

    expect(result.success).toBe(true);
    expectValidUnifiedRecord(result.data, expectCustomFields);
    return result;
  }

  const timeoutMs = 45000;

  describe("Unification test scenarios (R1)", () => {
    it(
      "U1 – Clean, well-formed inputs (baseline) with XML",
      async () => {
        const u1XmlInput = `
<course>
  <title>Introduction to Data Science</title>
  <description>Learn the fundamentals of data science including data analysis, visualization, and basic machine learning techniques.</description>
  <language>EN</language>
  <topicDomain>Data Science</topicDomain>
  <contentLanguage>English</contentLanguage>
  <geographicScope>Europe</geographicScope>
  <contextualScope>Academic Research</contextualScope>
</course>`;

        const result = await runScenario("U1", u1XmlInput);
        expect(result.data.title).toBeTruthy();
      },
      timeoutMs,
    );

    it(
      "U2 – Heterogeneous schemas and field naming",
      async () => {
        const u2Input = {
          course_name: "Advanced AI",
          prereqs: ["Intro to CS", "Math"],
          credits_ects: 5,
          provider_notes: {
            delivery_mode: "hybrid",
            campus: "North",
          },
        };

        const result = await runScenario("U2", u2Input, true);
        expect(result.data.title).toBeTruthy();
      },
      timeoutMs,
    );

    it(
      "U3 – Missing and partial information",
      async () => {
        const u3Input = {
          title: "Basic Math",
        };

        const result = await runScenario("U3", u3Input);
        expect(result.data.title).toBeTruthy();
      },
      timeoutMs,
    );

    it(
      "U4 – Provider-specific extensions and extra fields",
      async () => {
        const u4Input = {
          title: "Data Structures",
          internal_code: "CS202",
          campus: "North",
          instructor_email: "prof@univ.edu",
          metadata: {
            prerequisites: ["Programming I"],
            registration: {
              deadline: "2026-04-19",
              seats: 27,
            },
          },
        };

        const result = await runScenario("U4", u4Input, true);
        expect(result.data.customMetaDataField).toBeDefined();
      },
      timeoutMs,
    );

    it(
      "U5 – Multilingual and cross-provider records",
      async () => {
        const u5Input = {
          titulo: "Programación Computacional",
          language: "Spanish",
          descripcion: "Curso introductorio con recursos en español e inglés.",
        };

        const result = await runScenario("U5", u5Input, true);
        expect(result.data.title).toBeTruthy();
      },
      timeoutMs,
    );
  });

  describe("Enrichment test scenarios (R2)", () => {
    it(
      "E1 – Straightforward topic and level inference",
      async () => {
        const e1Input = {
          title: "Introduction to AI",
          description: "An introductory course on artificial intelligence.",
        };

        const result = await runScenario("E1", e1Input);
        expect(result.data.topicDomain).toBeDefined();
      },
      timeoutMs,
    );

    it(
      "E2 – Multi-topic and cross-disciplinary courses",
      async () => {
        const e2Input = {
          title: "Ethics and Law in Artificial Intelligence",
          description:
            "Discussing the legal ramifications and moral dilemmas in advanced machine learning systems.",
        };

        const result = await runScenario("E2", e2Input);
        expect(result.data.topicDomain).toBeDefined();
      },
      timeoutMs,
    );

    it(
      "E3 – Sparse or noisy descriptions",
      async () => {
        const e3Input = {
          title: "Seminar",
          description:
            "Join us to synergize out-of-the-box thinking in a disruptive paradigm!",
        };

        const result = await runScenario("E3", e3Input);
        expect(result.data.topicDomain).toBeDefined();
      },
      timeoutMs,
    );

    it(
      "E4 – Multilingual content enrichment",
      async () => {
        const e4Input = {
          title: "Introduzione al machine learning",
          description: "Corso base per imparare l'intelligenza artificiale.",
          language: "Italian",
        };

        const result = await runScenario("E4", e4Input);
        expect(result.data.topicDomain).toBeDefined();
      },
      timeoutMs,
    );

    it(
      "E5 – Edge cases and domain boundaries",
      async () => {
        const e5Input = {
          title: "Yoga and Meditation for Programmers",
          description:
            "Physical wellness and stretching to prevent RSI for developers.",
        };

        const result = await runScenario("E5", e5Input);
        expect(result.data.topicDomain).toBeDefined();
      },
      timeoutMs,
    );
  });
});

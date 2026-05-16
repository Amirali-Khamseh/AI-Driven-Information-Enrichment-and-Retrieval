import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../route";
import * as adminAuth from "@/lib/adminAuth";
import * as consolidationService from "@/services/consolidationService";
import * as azureBlobService from "@/services/azureBlobService";
import * as azureSearchService from "@/services/azureSearchService";

// Mock external services
vi.mock("@/lib/adminAuth", () => ({
  extractBearerToken: vi.fn(),
  isValidAdminToken: vi.fn(),
}));

vi.mock("@/services/consolidationService", () => ({
  consolidationService: vi.fn(),
}));

vi.mock("@/services/azureBlobService", () => ({
  uploadBlob: vi.fn(),
}));

vi.mock("@/services/azureSearchService", () => ({
  indexDocument: vi.fn(),
}));

vi.mock("@/lib/db-init", () => ({
  ensureDatabaseInitialized: vi.fn().mockResolvedValue(true),
}));

describe("POST API /api/ingest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (adminAuth.isValidAdminToken as any).mockReturnValue(true);
    (azureBlobService.uploadBlob as any).mockResolvedValue(
      "https://fake-url.com/blob.json",
    );
    (azureSearchService.indexDocument as any).mockResolvedValue(undefined);
  });

  async function createRequest(
    body: any,
    contentType: string = "application/json",
  ) {
    return new NextRequest("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "Content-Type": contentType,
        Authorization: "Bearer valid-token",
      },
      body: JSON.stringify(body),
    });
  }

  describe("Unification test scenarios (R1)", () => {
    it("U1 – Clean, well-formed inputs (baseline)", async () => {
      const u1Input = {
        title: "Introduction to Computer Science",
        description: "A foundational course in CS.",
        provider: "University X",
        ects: 6,
        language: "English",
      };

      const req = await createRequest(u1Input);

      // Assume AI handles it perfectly
      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Introduction to Computer Science",
          description: "A foundational course in CS.",
          language: "English",
          topicDomain: "Computer Science",
          contentLanguage: "English",
          geographicScope: "Global",
          contextualScope: "Undergraduate",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.title).toBe("Introduction to Computer Science");
    });

    it("U2 – Heterogeneous schemas and field naming", async () => {
      const u2Input = {
        course_name: "Advanced AI",
        prereqs: ["Intro to CS", "Math"],
        credits_ects: 5,
      };

      const req = await createRequest(u2Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Advanced AI",
          description: "An advanced course on AI techniques.",
          language: "English",
          topicDomain: "Artificial Intelligence",
          contentLanguage: "English",
          geographicScope: "Global",
          contextualScope: "Graduate",
          customMetaDataField: [
            { name: "prerequisites", value: ["Intro to CS", "Math"] },
          ],
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.title).toBe("Advanced AI");
    });

    it("U3 – Missing and partial information", async () => {
      const u3Input = {
        title: "Basic Math",
        // Missing ECTS, language, description
      };

      const req = await createRequest(u3Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Basic Math",
          description: "Not provided",
          language: "Unknown",
          topicDomain: "Mathematics",
          contentLanguage: "Unknown",
          geographicScope: "Local",
          contextualScope: "Adult Education",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });

    it("U4 – Provider-specific extensions and extra fields", async () => {
      const u4Input = {
        title: "Data Structures",
        internal_code: "CS202",
        campus: "North",
        instructor_email: "prof@univ.edu",
      };

      const req = await createRequest(u4Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Data Structures",
          description: "Covers core data structures.",
          language: "English",
          topicDomain: "Computer Science",
          contentLanguage: "English",
          geographicScope: "Campus",
          contextualScope: "Undergraduate",
          customMetaDataField: [
            { name: "internal_code", value: "CS202" },
            { name: "campus", value: "North" },
          ],
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });

    it("U5 – Multilingual and cross-provider records", async () => {
      const u5Input = {
        titulo: "Programación Computacional", // Spanish title
        language: "Spanish",
      };

      const req = await createRequest(u5Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Programación Computacional",
          description: "Curso de programación básica.",
          language: "Spanish",
          topicDomain: "Computer Science",
          contentLanguage: "Spanish",
          geographicScope: "Regional",
          contextualScope: "Undergraduate",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });
  });

  describe("Enrichment test scenarios (R2)", () => {
    it("E1 – Straightforward topic and level inference", async () => {
      const e1Input = {
        title: "Introduction to AI",
        description: "An introductory course on artificial intelligence.",
      };

      const req = await createRequest(e1Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Introduction to AI",
          description: "An introductory course on artificial intelligence.",
          language: "English",
          topicDomain: "Artificial Intelligence",
          contentLanguage: "English",
          geographicScope: "Global",
          contextualScope: "Undergraduate",
          topics: ["Artificial Intelligence", "Introduction"],
          level: "Introductory",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.topics).toContain("Artificial Intelligence");
    });

    it("E2 – Multi-topic and cross-disciplinary courses", async () => {
      const e2Input = {
        title: "Ethics and Law in Artificial Intelligence",
      };

      const req = await createRequest(e2Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Ethics and Law in Artificial Intelligence",
          description:
            "Discussing the legal ramifications and moral dilemmas in advanced machine learning systems.",
          language: "English",
          topicDomain: "Artificial Intelligence",
          contentLanguage: "English",
          geographicScope: "Global",
          contextualScope: "Graduate",
          topics: ["Artificial Intelligence", "Ethics", "Law"],
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.topics).toContain("Law");
      expect(json.data.topics).toContain("Ethics");
    });

    it("E3 – Sparse or noisy descriptions", async () => {
      const e3Input = {
        title: "Seminar",
        description:
          "Join us to synergize out-of-the-box thinking in a disruptive paradigm!",
      };

      const req = await createRequest(e3Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Seminar",
          description:
            "Join us to synergize out-of-the-box thinking in a disruptive paradigm!",
          language: "English",
          topicDomain: "General",
          contentLanguage: "English",
          geographicScope: "Local",
          contextualScope: "Workshop",
          topics: ["General", "Business"],
          level: "Unknown",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });

    it("E4 – Multilingual content enrichment", async () => {
      const e4Input = {
        title: "Introduzione al machine learning",
        description: "Corso base.",
      };

      const req = await createRequest(e4Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Introduzione al machine learning",
          description: "Corso base per imparare l'intelligenza artificiale.",
          language: "Italian",
          topicDomain: "Machine Learning",
          contentLanguage: "Italian",
          geographicScope: "Regional",
          contextualScope: "Undergraduate",
          topics: ["Machine Learning"],
          level: "Introductory",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });

    it("E5 – Edge cases and domain boundaries", async () => {
      const e5Input = {
        title: "Yoga and Meditation for Programmers",
        description: "Physical wellness for developers.",
      };

      const req = await createRequest(e5Input);

      (consolidationService.consolidationService as any).mockResolvedValue({
        success: true,
        data: {
          title: "Yoga and Meditation for Programmers",
          description:
            "Physical wellness and stretching to prevent RSI for developers.",
          language: "English",
          topicDomain: "Wellness",
          contentLanguage: "English",
          geographicScope: "Local",
          contextualScope: "Continuing Education",
          topics: ["Wellness", "Programming Supplement"],
          level: "All Levels",
        },
        timestamp: new Date().toISOString(),
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
    });
  });
});

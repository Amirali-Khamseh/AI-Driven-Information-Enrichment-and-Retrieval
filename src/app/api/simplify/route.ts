import { NextRequest, NextResponse } from "next/server";
import { getGeminiClient } from "@/utils/GeminiClient";
import { GEMINI_MODEL, SIMPLIFY_PROMPT } from "@/app/const";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";

    if (!text) {
      return NextResponse.json(
        { success: false, message: "Field 'text' is required" },
        { status: 400 },
      );
    }

    const client = getGeminiClient();
    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: `${SIMPLIFY_PROMPT}\n\nOriginal content:\n${text}`,
      config: {
        temperature: 0.15,
        maxOutputTokens: 256,
      },
    });

    const simplified = response?.text?.trim();

    if (!simplified) {
      throw new Error("Model returned an empty response");
    }

    return NextResponse.json({ success: true, simplified }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Simplification request failed";
    console.error("Simplify error:", error);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

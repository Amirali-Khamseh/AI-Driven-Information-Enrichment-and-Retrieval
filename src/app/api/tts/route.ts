import { NextRequest, NextResponse } from "next/server";
import { buildCourseTtsNarrationText } from "@/lib/courseTtsNarration";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function escapeSsml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildSsml(
  text: string,
  voiceName: string,
  rate: number,
  pitch: number,
): string {
  const escapedText = escapeSsml(text);
  const ratePercent = Math.round((rate - 1) * 100);
  const pitchPercent = Math.round(pitch);
  const rateValue = `${ratePercent >= 0 ? "+" : ""}${ratePercent}%`;
  const pitchValue = `${pitchPercent >= 0 ? "+" : ""}${pitchPercent}%`;

  return `<?xml version="1.0" encoding="utf-8"?>
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">
  <voice name="${voiceName}">
    <prosody rate="${rateValue}" pitch="${pitchValue}">${escapedText}</prosody>
  </voice>
</speak>`;
}

export async function GET(req: NextRequest) {
  try {
    const speechKey = process.env.AZURE_SPEECH_KEY;
    const speechRegion = process.env.AZURE_SPEECH_REGION;

    if (!speechKey || !speechRegion) {
      return NextResponse.json(
        {
          success: false,
          message:
            "AZURE_SPEECH_KEY and AZURE_SPEECH_REGION must be configured",
        },
        { status: 500 },
      );
    }

    const textOverride = req.nextUrl.searchParams.get("text")?.trim() || "";

    const title = req.nextUrl.searchParams.get("title") || "Untitled result";
    const description =
      req.nextUrl.searchParams.get("description") || "No description available";
    const topicDomain =
      req.nextUrl.searchParams.get("topicDomain") || "Unknown topic";
    const contentLanguage =
      req.nextUrl.searchParams.get("contentLanguage") || "Unknown language";
    const geographicScope =
      req.nextUrl.searchParams.get("geographicScope") || "Unknown region";
    const contextualScope =
      req.nextUrl.searchParams.get("contextualScope") || "Unknown scope";

    const voiceName =
      req.nextUrl.searchParams.get("voiceName") ||
      process.env.AZURE_SPEECH_DEFAULT_VOICE ||
      "en-US-JennyNeural";

    const rate = clamp(
      Number(req.nextUrl.searchParams.get("rate") || 1),
      0.5,
      1.5,
    );
    const pitch = clamp(
      Number(req.nextUrl.searchParams.get("pitch") || 0),
      -20,
      20,
    );

    const explanationText =
      textOverride ||
      buildCourseTtsNarrationText({
        title,
        description,
        topicDomain,
        contentLanguage,
        geographicScope,
        contextualScope,
      });

    const ssml = buildSsml(explanationText, voiceName, rate, pitch);
    const endpoint = `https://${speechRegion}.tts.speech.microsoft.com/cognitiveservices/v1`;

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": speechKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "thesis-project/tts",
      },
      body: ssml,
      cache: "no-store",
    });

    if (!upstream.ok || !upstream.body) {
      const errorText = await upstream.text();
      return NextResponse.json(
        {
          success: false,
          message: `Speech synthesis failed: ${errorText || upstream.statusText}`,
        },
        { status: upstream.status || 500 },
      );
    }

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Text-to-speech request failed";
    console.error("TTS error:", error);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

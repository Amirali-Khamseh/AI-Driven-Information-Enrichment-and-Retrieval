import { NextRequest, NextResponse } from "next/server";
import { searchBlobs } from "@/services/azureBlobService";

export async function GET(req: NextRequest) {
  try {
    const query = (req.nextUrl.searchParams.get("q") || "").trim();
    const parsedTop = parseInt(req.nextUrl.searchParams.get("top") || "100", 10);
    const top = Number.isFinite(parsedTop) && parsedTop > 0 ? parsedTop : 100;

    const results = await searchBlobs(query, top);

    return NextResponse.json(
      {
        success: true,
        query: query.length > 0 ? query : null,
        count: results.length,
        results,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Blob Search request failed:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to perform blob search.",
      },
      { status: 500 }
    );
  }
}

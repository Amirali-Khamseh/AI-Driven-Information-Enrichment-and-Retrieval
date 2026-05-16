import { NextRequest, NextResponse } from "next/server";
import { hybridSearch, listDocuments } from "@/services/azureSearchService";
import { recordSearchQuery } from "@/lib/searchTelemetry";
import { ensureDatabaseInitialized } from "@/lib/db-init";

export async function GET(req: NextRequest) {
  try {
    // Ensure database is initialized
    await ensureDatabaseInitialized();

    const query = (req.nextUrl.searchParams.get("q") || "").trim();
    const parsedTop = parseInt(req.nextUrl.searchParams.get("top") || "6", 10);
    const top = Number.isFinite(parsedTop) && parsedTop > 0 ? parsedTop : 6;
    const hybridTop = query.length > 0 ? Math.min(top, 6) : top;

    const results =
      query.length > 0
        ? await hybridSearch(query, hybridTop)
        : await listDocuments(top);

    if (query.length > 0) {
      try {
        await recordSearchQuery(query);
      } catch (telemetryError) {
        console.warn("Search telemetry write failed:", telemetryError);
      }
    }

    return NextResponse.json(
      {
        success: true,
        query: query.length > 0 ? query : null,
        count: results.length,
        results,
      },
      { status: 200 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed";
    console.error("Search error:", error);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

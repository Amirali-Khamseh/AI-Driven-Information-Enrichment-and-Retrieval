import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, isValidAdminToken } from "@/lib/adminAuth";
import { getVisitorMetrics } from "@/lib/visitorTelemetry";
import { ensureDatabaseInitialized } from "@/lib/db-init";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    // Ensure database is initialized
    await ensureDatabaseInitialized();

    const token = extractBearerToken(req.headers.get("authorization"));
    if (!isValidAdminToken(token)) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 },
      );
    }

    // Get days parameter from query, default to 30
    const { searchParams } = new URL(req.url);
    const daysParam = searchParams.get("days");
    const days = daysParam
      ? Math.max(1, Math.min(365, parseInt(daysParam, 10)))
      : 30;

    const metrics = await getVisitorMetrics(days);

    return NextResponse.json(
      {
        success: true,
        data: metrics,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error fetching visitor metrics:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch visitor metrics",
      },
      { status: 500 },
    );
  }
}

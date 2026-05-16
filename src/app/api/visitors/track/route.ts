import { recordPageVisit } from "@/lib/visitorTelemetry";
import { ensureDatabaseInitialized } from "@/lib/db-init";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // Ensure database is initialized
    await ensureDatabaseInitialized();

    const body = await request.json();
    const { pagePath } = body;

    if (!pagePath || typeof pagePath !== "string") {
      return Response.json(
        { success: false, message: "Invalid pagePath provided" },
        { status: 400 },
      );
    }

    await recordPageVisit(pagePath);

    return Response.json(
      { success: true, message: "Page visit recorded" },
      { status: 200 },
    );
  } catch (error) {
    console.error("Error tracking page visit:", error);
    return Response.json(
      {
        success: false,
        message: "Failed to record page visit",
      },
      { status: 500 },
    );
  }
}

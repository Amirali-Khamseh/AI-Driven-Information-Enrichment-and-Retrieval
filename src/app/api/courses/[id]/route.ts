import { NextRequest, NextResponse } from "next/server";
import { getDocumentById } from "@/services/azureSearchService";
import { downloadBlob } from "@/services/azureBlobService";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    const doc = await getDocumentById(id);
    if (!doc) {
      return NextResponse.json(
        { success: false, message: "Course not found" },
        { status: 404 },
      );
    }

    let blobData: Record<string, unknown> | null = null;
    if (doc.blobUrl) {
      try {
        const blobName = doc.blobUrl.split("/").pop();
        if (blobName) {
          blobData = await downloadBlob(blobName);
        }
      } catch (err) {
        console.error("Blob download error:", err);
      }
    }

    return NextResponse.json(
      { success: true, document: doc, blobData },
      { status: 200 },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch course";
    console.error("Course fetch error:", error);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

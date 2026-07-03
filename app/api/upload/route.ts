import { NextRequest, NextResponse } from "next/server";
import { indexUploadedFile } from "@/lib/repository";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json(
        { error: "No file uploaded" },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const indexed = await indexUploadedFile(file.name, buffer);

    return NextResponse.json({
      success: true,
      ...indexed,
    });
  } catch (error) {
    console.error("Upload failed:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to index repository",
      },
      { status: 500 }
    );
  }
}
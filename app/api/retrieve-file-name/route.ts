import { NextResponse } from "next/server";
import { getRepoStats } from "@/lib/vectordb";

export async function POST(req: Request) {
  try {
    const { repoId } = await req.json();

    if (!repoId) {
      return NextResponse.json(
        { fileName: null, fileCount: 0, chunkCount: 0 },
        { status: 400 }
      );
    }

    const repo = getRepoStats(repoId);

    if (!repo) {
      return NextResponse.json(
        { fileName: null, fileCount: 0, chunkCount: 0 },
        { status: 404 }
      );
    }

    return NextResponse.json({
      fileName: repo.repoName,
      fileCount: repo.fileCount,
      chunkCount: repo.chunkCount,
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { fileName: null, fileCount: 0, chunkCount: 0 },
      { status: 500 }
    );
  }
}
import { NextRequest, NextResponse } from "next/server";
import { askGroq } from "@/lib/groq";
import { buildContext } from "@/lib/rag";
import { getRepo, searchRepoChunks } from "@/lib/vectordb";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const repoId = String(body.repoId ?? "").trim();
    const question = String(body.question ?? "").trim();

    if (!repoId || !question) {
      return NextResponse.json(
        { error: "repoId and question are required" },
        { status: 400 }
      );
    }

    const repo = getRepo(repoId);

    if (!repo) {
      return NextResponse.json({ error: "Repository not found" }, { status: 404 });
    }

    const retrievedChunks = await searchRepoChunks(repoId, question, 8);
    // console.log('Retrieved Chunks:', retrievedChunks);
    const context = buildContext(retrievedChunks);
    const answer = await askGroq({
      question,
      repoName: repo.repoName,
      context,
    });

    return NextResponse.json({
      answer,
      repo: {
        repoId: repo.repoId,
        repoName: repo.repoName,
        fileCount: repo.fileCount,
        chunkCount: repo.chunkCount,
      },
      sources: retrievedChunks.map((chunk) => ({
        filePath: chunk.filePath,
        // symbolType: chunk.symbolType,
        symbolName: chunk.symbolName,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        score: chunk.score,
        content: chunk.content,
      })),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Chat request failed",
      },
      { status: 500 }
    );
  }
}
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { Chunk } from "./chunker";
import { generateEmbedding, generateEmbeddings } from "./embeddings";
import type { EmbeddedChunk } from "./embeddings";

export type RepoRecord = {
  repoId: string;
  repoName: string;
  archiveName: string;
  rootPath: string;
  fileCount: number;
  chunkCount: number;
  createdAt?: string;
};

export type StoredChunk = Chunk & {
  repoId: string;
  repoName: string;
  archiveName: string;
  symbolName: string;
  searchableText: string;
  embedding: string;
};

export type RetrievedChunk = StoredChunk & {
  score: number;
};

const dataDir = path.join(process.cwd(), "data");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, {
    recursive: true,
  });
}

const db = new Database(
  path.join(dataDir, "vectors.db")
);

function ensureEmbeddingColumn() {
  const columns = db.prepare(`PRAGMA table_info(chunks)`).all() as Array<{ name: string }>;
  const hasEmbeddingColumn = columns.some((column) => column.name === "embedding");

  if (!hasEmbeddingColumn) {
    db.exec(`ALTER TABLE chunks ADD COLUMN embedding TEXT`);
  }
}

db.exec(`
CREATE TABLE IF NOT EXISTS repos (
  repoId TEXT PRIMARY KEY,
  repoName TEXT NOT NULL,
  archiveName TEXT NOT NULL,
  rootPath TEXT NOT NULL,
  fileCount INTEGER NOT NULL,
  chunkCount INTEGER NOT NULL,
  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,

  repoId TEXT NOT NULL,

  repoName TEXT NOT NULL,

  archiveName TEXT NOT NULL,

  filePath TEXT NOT NULL,

  symbolType TEXT NOT NULL,

  symbolName TEXT NOT NULL,

  startLine INTEGER NOT NULL,

  endLine INTEGER NOT NULL,

  chunkIndex INTEGER NOT NULL,

  content TEXT NOT NULL,

  searchableText TEXT NOT NULL,

  embedding TEXT NOT NULL,

  createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chunks_repo ON chunks(repoId);
CREATE INDEX IF NOT EXISTS idx_chunks_repo_file ON chunks(repoId, filePath, chunkIndex);
`);

ensureEmbeddingColumn();

function makeSearchableText(chunk: Chunk) {
  return [chunk.filePath, chunk.type, chunk.name, chunk.content]
    .join("\n")
    .toLowerCase();
}

function cosineSimilarity(left: number[], right: number[]) {
  const length = Math.min(left.length, right.length);
  let dotProduct = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (let index = 0; index < length; index += 1) {
    const leftValue = left[index] ?? 0;
    const rightValue = right[index] ?? 0;

    dotProduct += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

export function upsertRepo(repo: RepoRecord) {
  db.prepare(
    `
    INSERT INTO repos (
      repoId,
      repoName,
      archiveName,
      rootPath,
      fileCount,
      chunkCount
    ) VALUES (@repoId, @repoName, @archiveName, @rootPath, @fileCount, @chunkCount)
    ON CONFLICT(repoId) DO UPDATE SET
      repoName = excluded.repoName,
      archiveName = excluded.archiveName,
      rootPath = excluded.rootPath,
      fileCount = excluded.fileCount,
      chunkCount = excluded.chunkCount
  `
  ).run(repo);
}

export function getRepo(repoId: string) {
  return db.prepare(
    `
      SELECT * FROM repos WHERE repoId = ?
    `
  ).get(repoId) as RepoRecord | undefined;
}

export function storeChunks(
  repo: Pick<RepoRecord, "repoId" | "repoName" | "archiveName">,
  chunks: Chunk[]
) {
  const insert = db.prepare(
    `
    INSERT INTO chunks (
      repoId,
      repoName,
      archiveName,
      filePath,
      symbolType,
      symbolName,
      startLine,
      endLine,
      chunkIndex,
      content,
      searchableText,
      embedding
    ) VALUES (
      @repoId,
      @repoName,
      @archiveName,
      @filePath,
      @symbolType,
      @symbolName,
      @startLine,
      @endLine,
      @chunkIndex,
      @content,
      @searchableText,
      @embedding
    )
  `
  );

  const preparedChunks: StoredChunk[] = chunks.map((chunk) => ({
    ...chunk,
    symbolName: chunk.name,
    repoId: repo.repoId,
    repoName: repo.repoName,
    archiveName: repo.archiveName,
    searchableText: makeSearchableText(chunk),
    embedding: JSON.stringify([]),
  }));

  const transaction = db.transaction((items: StoredChunk[]) => {
    for (const item of items) {
      insert.run({
        ...item,
        symbolType: item.type,
      });
    }
  });

  transaction(preparedChunks);
}

export async function storeEmbeddedChunks(
  repo: Pick<RepoRecord, "repoId" | "repoName" | "archiveName">,
  chunks: Chunk[]
) {
  const embeddedChunks = await generateEmbeddings(chunks);

  const insert = db.prepare(
    `
    INSERT INTO chunks (
      repoId,
      repoName,
      archiveName,
      filePath,
      symbolType,
      symbolName,
      startLine,
      endLine,
      chunkIndex,
      content,
      searchableText,
      embedding
    ) VALUES (
      @repoId,
      @repoName,
      @archiveName,
      @filePath,
      @symbolType,
      @symbolName,
      @startLine,
      @endLine,
      @chunkIndex,
      @content,
      @searchableText,
      @embedding
    )
  `
  );

  const transaction = db.transaction((items: StoredChunk[]) => {
    for (const item of items) {
      insert.run({
        ...item,
        symbolType: item.type,
      });
    }
  });

  const preparedChunks: StoredChunk[] = embeddedChunks.map((chunk: EmbeddedChunk) => ({
    ...chunk,
    symbolName: chunk.name,
    repoId: repo.repoId,
    repoName: repo.repoName,
    archiveName: repo.archiveName,
    searchableText: makeSearchableText(chunk),
    embedding: JSON.stringify(chunk.embedding),
  }));

  transaction(preparedChunks);
}

export async function backfillChunkEmbeddings(repoId: string) {
  const missingChunks = db.prepare(
    `
      SELECT * FROM chunks
      WHERE repoId = ? AND (embedding IS NULL OR embedding = '')
      ORDER BY filePath ASC, chunkIndex ASC
    `
  ).all(repoId) as StoredChunk[];

  if (missingChunks.length === 0) {
    return;
  }

  const embeddedChunks = await generateEmbeddings(missingChunks);

  const update = db.prepare(
    `
      UPDATE chunks
      SET embedding = ?
      WHERE repoId = ? AND filePath = ? AND chunkIndex = ?
    `
  );

  const transaction = db.transaction((items: StoredChunk[]) => {
    for (const item of items) {
      update.run(item.embedding, item.repoId, item.filePath, item.chunkIndex);
    }
  });

  transaction(
    embeddedChunks.map((chunk: EmbeddedChunk) => ({
      ...chunk,
      symbolName: chunk.name,
      repoId,
      repoName: missingChunks[0]?.repoName ?? "",
      archiveName: missingChunks[0]?.archiveName ?? "",
      searchableText: makeSearchableText(chunk),
      embedding: JSON.stringify(chunk.embedding),
    }))
  );
}

export function getRepoStats(repoId: string) {
  const repo = getRepo(repoId);

  if (!repo) {
    return null;
  }

  const fileStats = db.prepare(
    `
      SELECT
        COUNT(DISTINCT filePath) AS fileCount,
        COUNT(*) AS chunkCount
      FROM chunks
      WHERE repoId = ?
    `
  ).get(repoId) as { fileCount: number; chunkCount: number } | undefined;

  return {
    ...repo,
    fileCount: fileStats?.fileCount ?? repo.fileCount,
    chunkCount: fileStats?.chunkCount ?? repo.chunkCount,
  };
}

export function getRepoChunks(repoId: string) {
  return db.prepare(
    `
      SELECT * FROM chunks
      WHERE repoId = ?
      ORDER BY filePath ASC, chunkIndex ASC
    `
  ).all(repoId) as StoredChunk[];
}

export async function searchRepoChunks(repoId: string, query: string, limit = 6) {
  let chunks = getRepoChunks(repoId);

  if (chunks.length === 0) {
    return [] as RetrievedChunk[];
  }

  if (chunks.some((chunk) => !chunk.embedding)) {
    await backfillChunkEmbeddings(repoId);
    chunks = getRepoChunks(repoId);
  }

  const queryEmbedding = await generateEmbedding(query, "query");

  const scoredChunks = chunks
    .map((chunk) => {
      const embedding = chunk.embedding ? (JSON.parse(chunk.embedding) as number[]) : [];

      return {
        ...chunk,
        score: cosineSimilarity(queryEmbedding, embedding),
      };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((left, right) => right.score - left.score);

  const selected = new Map<string, RetrievedChunk>();
  const byFile = new Map<string, StoredChunk[]>();

  for (const chunk of chunks) {
    const list = byFile.get(chunk.filePath) ?? [];
    list.push(chunk);
    byFile.set(chunk.filePath, list);
  }

  for (const chunk of scoredChunks.slice(0, limit)) {
    const key = `${chunk.filePath}:${chunk.chunkIndex}`;
    selected.set(key, chunk);

    const siblings = byFile.get(chunk.filePath) ?? [];

    for (const offset of [-1, 1]) {
      const sibling = siblings.find(
        (candidate) => candidate.chunkIndex === chunk.chunkIndex + offset
      );

      if (!sibling) {
        continue;
      }

      const siblingKey = `${sibling.filePath}:${sibling.chunkIndex}`;

      if (!selected.has(siblingKey)) {
        const siblingEmbedding = sibling.embedding ? (JSON.parse(sibling.embedding) as number[]) : [];

        selected.set(siblingKey, {
          ...sibling,
          score: Math.max(cosineSimilarity(queryEmbedding, siblingEmbedding) - 0.1, 0),
        });
      }
    }
  }

  return Array.from(selected.values())
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}
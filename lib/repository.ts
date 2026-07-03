import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { extractArchive } from "./extract";
import { scanRepository } from "./scanner";
import { chunkFiles } from "./chunker";
import { getRepoStats, storeEmbeddedChunks, upsertRepo } from "./vectordb";

export type RepositoryIndexResult = {
  repoId: string;
  repoName: string;
  archiveName: string;
  fileCount: number;
  chunkCount: number;
  rootPath: string;
};

function ensureDirectory(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export async function indexUploadedFile(fileName: string, buffer: Buffer) {
  const repoId = randomUUID();
  const uploadsDir = path.join(process.cwd(), "uploads");
  const repoDir = path.join(uploadsDir, repoId);
  const archiveDir = path.join(repoDir, "archive");
  const sourceDir = path.join(repoDir, "source");

  ensureDirectory(archiveDir);
  ensureDirectory(sourceDir);

  const archivePath = path.join(archiveDir, fileName);
  fs.writeFileSync(archivePath, buffer);

  const isZip = path.extname(fileName).toLowerCase() === ".zip";
  const repositoryRoot = isZip ? await extractArchive(archivePath, sourceDir) : archiveDir;

  const scannedFiles = scanRepository(repositoryRoot);
  const chunks = chunkFiles(scannedFiles);

  const repoName = path.basename(fileName, path.extname(fileName)) || repoId;

  await storeEmbeddedChunks(
    {
      repoId,
      repoName,
      archiveName: fileName,
    },
    chunks
  );

  const fileCount = new Set(scannedFiles.map((file) => file.path)).size;

  upsertRepo({
    repoId,
    repoName,
    archiveName: fileName,
    rootPath: repositoryRoot,
    fileCount,
    chunkCount: chunks.length,
  });

  const stats = getRepoStats(repoId);

  return {
    repoId,
    repoName,
    archiveName: fileName,
    fileCount: stats?.fileCount ?? fileCount,
    chunkCount: stats?.chunkCount ?? chunks.length,
    rootPath: repositoryRoot,
  } satisfies RepositoryIndexResult;
}
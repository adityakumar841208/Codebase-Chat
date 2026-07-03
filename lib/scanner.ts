import fs from "fs";
import path from "path";

const IGNORED_FOLDERS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
]);

export type ScannedFile = {
  path: string;
  content: string;
};

export function scanRepository(
  rootDir: string
): ScannedFile[] {
  const files: ScannedFile[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      const fullPath = path.join(
        currentDir,
        entry.name
      );

      if (
        entry.isDirectory() &&
        IGNORED_FOLDERS.has(entry.name)
      ) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      try {
        const content = fs.readFileSync(
          fullPath,
          "utf8"
        );

        files.push({
          path: fullPath,
          content,
        });
      } catch {
        continue;
      }
    }
  }

  walk(rootDir);

  return files;
}
import { Project } from "ts-morph";
import path from "path";
import { ScannedFile } from "./scanner";

export type Chunk = {
  filePath: string;
  type: "function" | "class" | "method" | "segment";
  name: string;
  startLine: number;
  endLine: number;
  chunkIndex: number;
  content: string;
};

const SEGMENT_LINE_COUNT = 120;
const SEGMENT_OVERLAP = 30;

function splitIntoSegments(content: string) {
  const lines = content.split(/\r?\n/);
  const segments: Array<{
    startLine: number;
    endLine: number;
    content: string;
  }> = [];

  if (lines.length === 0) {
    return segments;
  }

  let startLine = 1;

  while (startLine <= lines.length) {
    const endLine = Math.min(lines.length, startLine + SEGMENT_LINE_COUNT - 1);

    segments.push({
      startLine,
      endLine,
      content: lines.slice(startLine - 1, endLine).join("\n"),
    });

    if (endLine === lines.length) {
      break;
    }

    startLine = Math.max(endLine - SEGMENT_OVERLAP + 1, startLine + 1);
  }

  return segments;
}

export function chunkFiles(
  files: ScannedFile[]
): Chunk[] {
  const chunks: Chunk[] = [];

  const project = new Project({
    useInMemoryFileSystem: true,
  });

  for (const file of files) {
    const ext = path.extname(file.path);
    let chunkIndex = 0;

    /**
     * AST chunking only for TS/JS
     */
    if ([".ts", ".tsx", ".js", ".jsx"].includes(ext)) {
      try {
        const sourceFile = project.createSourceFile(file.path, file.content, {
          overwrite: true,
        });

        sourceFile.getFunctions().forEach((fn) => {
          chunks.push({
            filePath: file.path,
            type: "function",
            name: fn.getName() ?? "anonymous",
            startLine: fn.getStartLineNumber(),
            endLine: fn.getEndLineNumber(),
            chunkIndex: chunkIndex++,
            content: fn.getText(),
          });
        });

        sourceFile.getClasses().forEach((cls) => {
          const className = cls.getName() ?? "AnonymousClass";

          chunks.push({
            filePath: file.path,
            type: "class",
            name: className,
            startLine: cls.getStartLineNumber(),
            endLine: cls.getEndLineNumber(),
            chunkIndex: chunkIndex++,
            content: cls.getText(),
          });

          cls.getMethods().forEach((method) => {
            chunks.push({
              filePath: file.path,
              type: "method",
              name: `${className}.${method.getName()}`,
              startLine: method.getStartLineNumber(),
              endLine: method.getEndLineNumber(),
              chunkIndex: chunkIndex++,
              content: method.getText(),
            });
          });
        });
      } catch (error) {
        console.error(`Chunking failed for ${file.path}`, error);
      }
    }

    splitIntoSegments(file.content).forEach((segment, index) => {
      chunks.push({
        filePath: file.path,
        type: "segment",
        name: `${path.basename(file.path)}#${segment.startLine}-${segment.endLine}`,
        startLine: segment.startLine,
        endLine: segment.endLine,
        chunkIndex: chunkIndex + index,
        content: segment.content,
      });
    });
  }

  return chunks;
}
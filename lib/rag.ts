import { RetrievedChunk } from "./vectordb";

export function buildContext(chunks: RetrievedChunk[]) {
  if (chunks.length === 0) {
    return "No relevant code was retrieved for this question.";
  }

  return chunks
    .map((chunk, index) => {
      const excerpt =
        chunk.content.length > 2200 ? `${chunk.content.slice(0, 2200)}\n...` : chunk.content;

      return [
        `Context ${index + 1}: ${chunk.filePath}`,
        `Type: ${chunk.symbolType} | Name: ${chunk.symbolName} | Lines: ${chunk.startLine}-${chunk.endLine} | Score: ${chunk.score.toFixed(2)}`,
        excerpt,
      ].join("\n");
    })
    .join("\n\n---\n\n");
}

export function buildAnswerPrompt(options: {
  repoName: string;
  question: string;
  context: string;
}) {
  return `Repository: ${options.repoName}\n\nQuestion: ${options.question}\n\nRelevant code:\n${options.context}`;
}
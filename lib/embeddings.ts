import { Chunk } from "./chunker";
import { EmbeddingModel, ExecutionProvider, FlagEmbedding } from "fastembed";

export type EmbeddedChunk = Chunk & {
  embedding: number[];
};

type EmbeddingProvider = {
  queryEmbed(text: string): Promise<number[]>;
  passageEmbed(
    texts: string[],
    batchSize: number
  ): AsyncGenerator<number[][], void, unknown>;
};

const EMBEDDING_DIMENSION = 384;

let providerPromise: Promise<EmbeddingProvider> | null = null;

function normalizeVector(vector: number[]) {
  const magnitude = Math.sqrt(
    vector.reduce((sum, value) => sum + value * value, 0)
  );

  if (magnitude === 0) {
    return vector;
  }

  return vector.map((value) => value / magnitude);
}

function hashString(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

function tokenizeForEmbedding(text: string) {
  const normalized = text.toLowerCase().replace(/[^a-z0-9_./-]+/g, " ");
  const tokens = normalized
    .split(/\s+/g)
    .map((token) => token.trim())
    .filter((token) => token.length > 1);

  const charNGrams: string[] = [];

  for (const token of tokens) {
    if (token.length <= 3) {
      charNGrams.push(token);
      continue;
    }

    for (let index = 0; index <= token.length - 3; index += 1) {
      charNGrams.push(token.slice(index, index + 3));
    }
  }

  return [...tokens, ...charNGrams];
}

function buildLocalEmbedding(text: string) {
  const vector = new Array(EMBEDDING_DIMENSION).fill(0);
  const terms = tokenizeForEmbedding(text);

  for (const term of terms) {
    const bucket = hashString(term) % EMBEDDING_DIMENSION;
    const weight = Math.max(term.length / 4, 1);

    vector[bucket] += weight;
  }

  return normalizeVector(vector);
}

async function createFastembedProvider(): Promise<EmbeddingProvider> {
  try {
    const model = await FlagEmbedding.init({
      model: EmbeddingModel.BGESmallENV15,
      executionProviders: [ExecutionProvider.CPU],
      showDownloadProgress: false,
    });

    return {
      queryEmbed: async (text: string) => model.queryEmbed(text),
      passageEmbed: async function* (texts: string[], batchSize: number) {
        yield* model.passageEmbed(texts, batchSize);
      },
    };
  } catch (error) {
    console.warn(
      "fastembed is unavailable, using a local embedding fallback:",
      error instanceof Error ? error.message : error
    );

    return {
      queryEmbed: async (text: string) => buildLocalEmbedding(text),
      passageEmbed: async function* (texts: string[], batchSize: number) {
        for (let start = 0; start < texts.length; start += batchSize) {
          yield texts.slice(start, start + batchSize).map(buildLocalEmbedding);
        }
      },
    };
  }
}

async function getEmbeddingProvider() {
  if (!providerPromise) {
    providerPromise = createFastembedProvider();
  }

  return providerPromise;
}

function ensureVector(vector: number[]) {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error("Embedding generation failed");
  }

  return vector;
}

async function embedText(content: string, mode: "query" | "passage") {
  const provider = await getEmbeddingProvider();

  if (mode === "query") {
    return ensureVector(await provider.queryEmbed(content));
  }

  const generator = provider.passageEmbed([content], 1);
  const result = await generator.next();

  return ensureVector(result.value?.[0] ?? []);
}

export async function generateEmbedding(
  content: string,
  mode: "query" | "passage" = "query"
): Promise<number[]> {
  return embedText(content, mode);
}

export async function generateEmbeddings(
  chunks: Chunk[]
): Promise<EmbeddedChunk[]> {
  const provider = await getEmbeddingProvider();
  const texts = chunks.map((chunk) => [chunk.filePath, chunk.type, chunk.name, chunk.content].join("\n"));
  const generator = provider.passageEmbed(texts, 32);
  const embeddedVectors: number[][] = [];

  for await (const batch of generator) {
    embeddedVectors.push(...batch);
  }

  if (embeddedVectors.length !== chunks.length) {
    throw new Error("Embedding generation failed");
  }

  return chunks.map((chunk, index) => ({
    ...chunk,
    embedding: embeddedVectors[index],
  }));
}
type GroqMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export async function askGroq(options: {
  question: string;
  repoName: string;
  context: string;
  history?: GroqMessage[];
}) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey) {
    throw new Error("Missing GROQ_API_KEY");
  }

  const model = process.env.GROQ_MODEL ?? "llama-3.1-8b-instant";

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are a codebase assistant. Answer strictly from the provided repository context. If the context is insufficient, say what is missing. Cite files and line ranges when referencing code. Keep answers clear and practical.",
        },
        ...(options.history ?? []),
        {
          role: "user",
          content: `Repository: ${options.repoName}\n\nQuestion: ${options.question}\n\nRelevant context:\n${options.context}`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq request failed: ${errorText}`);
  }

  const data = await response.json();

  return data?.choices?.[0]?.message?.content?.trim() ?? "No answer returned.";
}
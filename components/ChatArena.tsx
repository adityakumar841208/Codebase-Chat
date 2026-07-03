"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MarkDown } from "./MarkDown";

type Message = {
  role: "user" | "ai";
  content: string;
  sources?: Source[];
};

type Source = {
  filePath: string;
  symbolType: string;
  symbolName: string;
  startLine: number;
  endLine: number;
  score: number;
  content: string;
};

type RepoInfo = {
  repoId: string;
  repoName: string;
  fileCount: number;
  chunkCount: number;
};

export default function ChatArena({ initialRepoId }: { initialRepoId?: string }) {
  const router = useRouter();
  const [repoId, setRepoId] = useState(initialRepoId ?? "");
  const [repoInfo, setRepoInfo] = useState<RepoInfo | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "ai",
      content:
        "Upload a repository archive to start.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");

  const repoLabel = useMemo(() => {
    if (repoInfo?.repoName) {
      return repoInfo.repoName;
    }

    if (repoId) {
      return repoId;
    }

    return "No repository loaded";
  }, [repoId, repoInfo?.repoName]);

  const uploadRepository = async () => {
    if (!selectedFile) {
      setError("Choose a .zip archive or source file first.");
      return;
    }

    setError("");
    setUploading(true);


    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      const responseText = await response.text();
      let data: any = null;

      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        throw new Error(responseText || "Upload failed");
      }

      if (!response.ok) {
        throw new Error(data.error ?? "Upload failed");
      }

      setRepoId(data.repoId);
      setRepoInfo({
        repoId: data.repoId,
        repoName: data.repoName,
        fileCount: data.fileCount,
        chunkCount: data.chunkCount,
      });

      setMessages([
        {
          role: "ai",
          content: `Indexed ${data.repoName}. I found ${data.fileCount} files and ${data.chunkCount} chunks. Ask about architecture, dependencies, data flow, or any implementation detail.`,
        },
      ]);

      router.push(`/chat/${data.repoId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !repoId) {
      if (!repoId) {
        setError("Upload a repository before chatting.");
      }

      return;
    }

    const userMessage: Message = {
      role: "user",
      content: input,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          repoId,
          question: input,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Chat failed");
      }

      const aiMessage: Message = {
        role: "ai",
        content: data.answer || "No response",
        sources: data.sources ?? [],
      };

      setRepoInfo(data.repo ?? repoInfo);

      setMessages((prev) => [...prev, aiMessage]);

    } catch (err) {
      setError(err instanceof Error ? err.message : "Error getting response");
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: "Error getting response" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!repoId) return;

    fetch("/api/retrieve-file-name", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ repoId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.fileCount === "number" || typeof data.chunkCount === "number") {
          setRepoInfo((prev) => ({
            repoId,
            repoName: prev?.repoName ?? data.fileName ?? repoId,
            fileCount: data.fileCount ?? prev?.fileCount ?? 0,
            chunkCount: data.chunkCount ?? prev?.chunkCount ?? 0,
          }));
        }

        if (data.fileName) {
          setFileName(data.fileName);
          setMessages((prev) => {
            const updatedMessages = [...prev];

            updatedMessages[0] = {
              ...updatedMessages[0],
              content:
                "The repository has been uploaded. Start asking questions about the codebase.",
            };

            return updatedMessages;
          });
        } else {
          router.push("/");
        }
      })
      .catch((err) => {
        console.error("Error fetching file name:", err);
      });
  }, [repoId, router]);

  return (
    <div className="grid min-h-[calc(90vh)] h-screen gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <aside className="rounded-3xl h-[95vh] border border-white/10 bg-white/5 p-5 shadow-2xl shadow-black/20 backdrop-blur-xl">
        <div className="mb-6 space-y-3">
          <p className="text-xs uppercase tracking-[0.35em] text-cyan-200/70">Codebase RAG</p>
          <h2 className="text-2xl font-semibold text-white">Upload, extract, index, ask.</h2>
          <p className="text-sm leading-6 text-slate-300">
            Drop a repository archive and this interface will run extraction, chunking, local retrieval, and Groq-powered answers over the code.
          </p>
        </div>

        {
          repoId ? (
            <p className=""><span className="text-xs uppercase tracking-[0.2em] text-cyan-200/70">Project Name: </span>{fileName || repoInfo?.repoName || repoId}</p>
          ) : (
            <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/60 p-4">
              <label className="block text-sm font-medium text-slate-200">Repository archive</label>
              <input
                type="file"
                accept=".zip,.ts,.tsx,.js,.jsx,.json,.md,.txt"
                onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                className="block w-full cursor-pointer rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-300 file:mr-4 file:rounded-lg file:border-0 file:bg-cyan-400 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-slate-950"
              />
              <button
                onClick={uploadRepository}
                disabled={uploading}
                className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {uploading ? "Indexing repository..." : "Upload and index"}
              </button>

              {error ? (
                <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">{error}</p>
              ) : null}
            </div>
          )
        }


        <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">
          <p className="text-xs uppercase tracking-[0.3em] text-slate-400">Active repository</p>
          <p className="mt-2 text-base font-medium text-white">{repoLabel}</p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-slate-400">Files</div>
              <div className="mt-1 text-lg font-semibold text-white">{repoInfo?.fileCount ?? "-"}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <div className="text-slate-400">Chunks</div>
              <div className="mt-1 text-lg font-semibold text-white">{repoInfo?.chunkCount ?? "-"}</div>
            </div>
          </div>
        </div>
      </aside>

      <section className="flex max-h-[94vh] flex-col overflow-hidden rounded-3xl border border-white/10 bg-slate-950/70 shadow-2xl shadow-black/30 backdrop-blur-xl">
        <div className="border-b border-white/10 px-5 py-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-cyan-200/70">Chat arena</p>
              <h3 className="mt-2 text-xl font-semibold text-white">Ask about the codebase</h3>
            </div>
            <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
              {repoId ? `Repo ${repoId.slice(0, 8)}...` : "No repo loaded"}
            </div>
          </div>
        </div>


        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-5 py-5">
          {messages.map((msg, index) => (
            <div
              key={index}
              className={`max-w-3xl  w-fit rounded-3xl px-4 py-3 text-sm leading-6 ${msg.role === "user"
                ? "ml-auto bg-cyan-400 my-4 text-slate-950"
                : "mr-auto border border-white/10 bg-white/5 text-slate-100"
                }`}
            >

              <MarkDown content={msg.content} />


              {msg.sources?.length ? (
                <div className="mt-4 space-y-2 rounded-2xl border border-white/10 bg-slate-950/60 p-3 text-xs text-slate-300">
                  <p className="font-medium text-slate-200">Sources used</p>

                  {msg.sources.map((source, sourceIndex) => (
                    <div
                      key={`${source.filePath}-${sourceIndex}`}
                      className="space-y-1"
                    >
                      <div className="font-medium text-cyan-200">
                        {source.filePath}:{source.startLine}-{source.endLine}
                      </div>

                      <div className="text-slate-400">
                        {source.symbolType} • {source.symbolName} • score{" "}
                        {source.score.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 p-4">
          <div className="flex flex-col gap-3 md:flex-row">
            <textarea
              className="min-h-12 custom-scrollbar flex-1 resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/70"
              value={input}
              rows={1}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Ask about routing, data flow, database usage, components, or any implementation detail..."
            />

            <button
              onClick={sendMessage}
              disabled={loading}
              className="rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60 md:self-end"
            >
              {loading ? "Thinking..." : "Send"}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-400">Press Enter to send, Shift+Enter for a new line.</p>
        </div>
      </section>
    </div>
  );
}
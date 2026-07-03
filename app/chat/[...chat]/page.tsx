type PageProps = {
  params: Promise<{
    chat: string[];
  }>;
};
import ChatArena from "@/components/ChatArena";

export default async function Chat({params} : PageProps ) {
  const {chat} = await params;

  return (
    <main className="min-h-screen px-4 py-4 text-white md:px-8">
      <div className="mx-auto max-w-7xl">
        <ChatArena initialRepoId={chat[0]} />
      </div>
    </main>
  );
}
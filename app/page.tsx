import { getChatGPTUser } from "@/app/chatgpt-auth";
import { FornadaApp } from "@/components/fornada-app";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getChatGPTUser();
  return <FornadaApp user={user} />;
}

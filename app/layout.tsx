import type { ReactNode } from "react";
import { Gate, Shell } from "@/components/Shell";
import { loadSession } from "@/lib/session";
import "./globals.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "AI获客",
  description: "把目标客户从一句话变成可跟进的线索",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await loadSession();
  return (
    <html lang="zh-CN">
      <body>
        {session.kind === "ready" ? <Shell session={session}>{children}</Shell> : <Gate session={session} />}
      </body>
    </html>
  );
}

import { PageHeader } from "@/components/PageHeader";
import { TaskCenter } from "@/components/TaskCenter";
import { canWrite } from "@/lib/labels";
import { listTasks } from "@/lib/pipeline";
import { loadSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const session = await loadSession();
  if (session.kind !== "ready") return null;
  const tasks = await listTasks(session.workspace.id);
  return (
    <>
      <PageHeader kicker="跟进" title="下一步写在这里" lede="到期日按北京时间比较。完成或重开都会留下一条动态。应用不会因此发信或提醒到邮箱。" />
      <TaskCenter tasks={tasks} canWrite={canWrite(session.workspace.role)} />
    </>
  );
}

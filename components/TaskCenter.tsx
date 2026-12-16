"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TaskItem } from "@/lib/records";
import { send } from "./client";

export function TaskCenter({ tasks, canWrite }: { tasks: TaskItem[]; canWrite: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"open" | "overdue" | "done" | "all">("open");
  const [error, setError] = useState<string | null>(null);
  const visible = tasks.filter((task) => {
    if (filter === "open") return task.status === "open";
    if (filter === "overdue") return task.overdue;
    if (filter === "done") return task.status === "done";
    return true;
  });

  async function toggle(task: TaskItem) {
    setError(null);
    try {
      await send(`/api/tasks/${task.id}`, "PATCH", { status: task.status === "done" ? "open" : "done" });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有更新");
    }
  }

  return (
    <div className="stack">
      <div className="chips">
        {(["open", "overdue", "done", "all"] as const).map((item) => (
          <button key={item} className={filter === item ? "chip on" : "chip"} type="button" onClick={() => setFilter(item)}>
            {item === "open" ? "未完成" : item === "overdue" ? "逾期" : item === "done" ? "已完成" : "全部"}
          </button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <section className="panel">
        {visible.length === 0 ? <p className="empty">这个视图里没有跟进。</p> : visible.map((task) => (
          <article key={task.id} className={task.status === "done" ? "task done" : task.overdue ? "task overdue" : "task"}>
            <strong>{task.title}</strong>
            <p className="small due">{task.assigneeName} · {task.dueOn || "无到期日"} {task.leadId ? <>· <Link href={`/leads/${task.leadId}`}>{task.leadName}</Link></> : null}</p>
            {canWrite ? <button className="btn tiny" type="button" onClick={() => toggle(task)}>{task.status === "done" ? "重新打开" : "完成"}</button> : null}
          </article>
        ))}
      </section>
    </div>
  );
}

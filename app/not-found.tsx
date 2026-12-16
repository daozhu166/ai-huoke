import Link from "next/link";

export default function NotFound() {
  return (
    <section className="panel">
      <h1>没有找到</h1>
      <p>这条内容不在当前工作区。</p>
      <Link className="btn" href="/leads">返回线索</Link>
    </section>
  );
}

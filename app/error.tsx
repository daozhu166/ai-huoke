"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="panel">
      <h1>页面没有打开</h1>
      <p>请重试。如果刚改过数据，刷新一次即可。</p>
      <button className="btn primary" type="button" onClick={reset}>重试</button>
    </section>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "工作台" },
  { href: "/search", label: "找客户" },
  { href: "/leads", label: "线索" },
  { href: "/tasks", label: "跟进" },
  { href: "/analytics", label: "分析" },
  { href: "/settings", label: "团队" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav">
      {LINKS.map((link) => {
        const active = link.href === "/" ? path === "/" : path.startsWith(link.href);
        return (
          <Link key={link.href} href={link.href} className={active ? "nav-link active" : "nav-link"}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

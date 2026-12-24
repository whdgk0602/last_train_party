import Link from "next/link";
import type { ReactNode } from "react";

/** 화면 맨 위 줄. children은 PC에서 오른쪽에 놓는 버튼이다. */
export function Brand({ home, wide, children }: { home?: boolean; wide?: boolean; children?: ReactNode }) {
  const inner = (
    <>
      <svg width="26" height="26" viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#2468E0" /><path d="M25.5 0H38.5L36.5 24H27.5Z" fill="#B9D2FF" /><circle cx="32" cy="39" r="13.5" stroke="#fff" strokeWidth="7.5" /></svg>
      막차모임
    </>
  );
  return <div className={wide ? "bar on-pc" : "bar"}>{home ? <span className="brand">{inner}</span> : <Link className="brand" href="/">{inner}</Link>}{children}</div>;
}

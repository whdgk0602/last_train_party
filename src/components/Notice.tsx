import type { ReactNode } from "react";
import { Benches } from "./Board.tsx";
import { Brand } from "./Brand.tsx";

/** 보여줄 결과가 없을 때 쓰는 화면. 무슨 일인지와 다음에 할 일만 알린다. */
export function Notice({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <>
      <Brand />
      <div className="handrail" aria-hidden />
      <main className="room">
        <div className="cols notice">
          <div className="col"><div className="top"><h1 className="ask">{title}</h1>{text && <p className="lead">{text}</p>}<div className="next">{children}</div></div></div>
          <div className="col"><Benches members={[]} /></div>
        </div>
      </main>
    </>
  );
}

/** 불러오는 동안 모임 화면과 같은 자리를 잡아 둔다. */
export function Loading() {
  const rows = <><i /><i /><i /></>;
  return (
    <>
      <Brand wide />
      <div className="handrail" aria-hidden />
      <main className="room">
        <div className="cols loading">
          <div className="col">
            <div className="top"><i className="b1" /><i className="b2" /><p role="status">모임을 불러오고 있어요</p><i className="b3" /><i className="b4" /></div>
            <div className="list" aria-hidden>{rows}</div>
          </div>
          <div className="col"><Benches members={[]} /><div className="list on-pc" aria-hidden>{rows}</div></div>
        </div>
      </main>
    </>
  );
}

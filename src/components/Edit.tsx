"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** 정보를 바꾸는 창. 휴대폰에서는 화면 전체, PC에서는 모임 화면 위에 열린다. */
// 안에서 연 역 고르기의 close도 React를 거쳐 여기까지 올라오므로 이 창의 것만 처리한다.
export function Edit({ title, onClose, children }: { title: string; onClose(): void; children(close: () => void): ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const close = () => dialog.current?.close();
  return (
    <dialog ref={dialog} className="picker edit" aria-label={title} onClose={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <header><h2>{title}</h2><button type="button" className="close" onClick={close}>닫기</button></header>
      {children(close)}
    </dialog>
  );
}

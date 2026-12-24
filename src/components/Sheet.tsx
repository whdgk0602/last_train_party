"use client";
import { useEffect, useRef, useState } from "react";

/** 되돌리기 어려운 일을 하기 전에 한 번 더 묻는다. 휴대폰에서는 아래에서, PC에서는 가운데에 열린다. */
export function Sheet({ title, text, action, danger, onConfirm, onClose }: { title: string; text: string; action: string; danger?: boolean; onConfirm(): Promise<unknown>; onClose(): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="sheet" aria-label={action} onClose={onClose}>
      <h2>{title}</h2><p>{text}</p>
      <div className="sheet-actions">
        <button type="button" className="second" onClick={() => dialog.current?.close()}>취소</button>
        <button type="button" className={danger ? "second danger" : "second"} disabled={busy} onClick={() => { setBusy(true); void onConfirm().finally(() => dialog.current?.close()); }}>{action}</button>
      </div>
    </dialog>
  );
}

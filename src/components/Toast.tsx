"use client";
import { useCallback, useEffect, useState } from "react";

const SHOW_MS = 5000;

/** 화면 아래에 잠깐 떴다 사라지는 알림 */
export function useToast() {
  const [message, setMessage] = useState({ text: "" });
  useEffect(() => {
    if (!message.text) return;
    const id = setTimeout(() => setMessage({ text: "" }), SHOW_MS);
    return () => clearTimeout(id);
  }, [message]);
  const say = useCallback((text: string) => setMessage({ text }), []); // 같은 글도 다시 띄운다
  return { say, toast: <p className="toast" role="status">{message.text}</p> };
}

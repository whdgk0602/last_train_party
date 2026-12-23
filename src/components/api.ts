/** 실패하면 화면에 보여줄 문장을 던진다. */
export class ApiError extends Error { code?: string; constructor(message: string, code?: string) { super(message); this.code = code; } }

export async function api<T = object>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch { throw new ApiError("연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.", data.code);
  return data;
}

export async function copy(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {}
  const area = Object.assign(document.createElement("textarea"), { value: text });
  area.style.cssText = "position:fixed;opacity:0";
  document.body.append(area);
  area.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { area.remove(); }
}

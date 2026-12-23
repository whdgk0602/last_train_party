/** 노선도에서 쓰는 노선 색. 색만으로 뜻을 전하지 않고 항상 이름을 함께 쓴다. */
const COLORS: Record<string, string> = {
  "1호선": "#0052a4", "2호선": "#00a84d", "3호선": "#ef7c1c", "4호선": "#00a5de", "5호선": "#996cac", "6호선": "#cd7c2f", "7호선": "#747f00", "8호선": "#e6186c", "9호선": "#bdb092",
  신분당선: "#d4003b", 수인분당선: "#f5a200", 공항철도: "#0090d2", 인천1호선: "#7ca8d5", 인천2호선: "#ed8b00",
};
export const lineColor = (line?: string) => (line && COLORS[line]) || "var(--rail)";

export function Lines({ lines }: { lines: string[] }) {
  return <span className="lines">{lines.map((l) => <span key={l} className="line"><i style={{ background: lineColor(l) }} aria-hidden />{l}</span>)}</span>;
}

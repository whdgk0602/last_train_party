/** 노선도에서 쓰는 노선 색과 그 위의 글자색. 색만으로 뜻을 전하지 않고 항상 이름을 함께 쓴다. */
const COLORS: Record<string, [background: string, text: string]> = {
  "1호선": ["#0052a4", "#ffffff"], "2호선": ["#00a84d", "#04160b"], "3호선": ["#ef7c1c", "#1a1206"], "4호선": ["#00a5de", "#04141b"], "5호선": ["#996cac", "#0e0712"],
  "6호선": ["#cd7c2f", "#1a1206"], "7호선": ["#747f00", "#000000"], "8호선": ["#e6186c", "#000000"], "9호선": ["#bdb092", "#17150f"],
  신분당선: ["#d4003b", "#ffffff"], 수인분당선: ["#f5a200", "#1a1100"], 공항철도: ["#0090d2", "#04141b"], 인천1호선: ["#7ca8d5", "#04141b"], 인천2호선: ["#ed8b00", "#1a1100"],
};
export const lineColor = (line: string): string | undefined => COLORS[line]?.[0];
export const lineText = (line: string) => COLORS[line]?.[1] ?? "inherit";

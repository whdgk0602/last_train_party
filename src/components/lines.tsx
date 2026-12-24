import { lineColor, lineText } from "./line-colors.ts";

export function LineBadge({ line }: { line: string }) {
  const color = lineColor(line);
  return <span className="line" style={color ? { background: color, color: lineText(line) } : undefined}>{line}</span>;
}
export function Lines({ lines }: { lines: string[] }) {
  return <span className="lines">{lines.map((l) => <LineBadge key={l} line={l} />)}</span>;
}

import { useId } from 'react';

type LessonDiagramData = {
  title: string;
  altText: string;
  nodes: {
    id: string;
    label: string;
    sublabel?: string;
    x: number;
    y: number;
    kind: string;
  }[];
  edges: { from: string; to: string; label?: string; dashed?: boolean }[];
};

export const LESSON_NODE_WIDTH = 96;
export const LESSON_NODE_HEIGHT = 64;
export const LESSON_LABEL_FONT_SIZE = 13;
export const LESSON_SUBLABEL_FONT_SIZE = 12;
export const LESSON_EDGE_LABEL_FONT_SIZE = 12;
export const LESSON_DIAGRAM_MIN_WIDTH = 920;
const LESSON_LABEL_MAX_UNITS = 6.8;
const LESSON_SUBLABEL_MAX_UNITS = 7.2;

function charWidth(char: string) {
  return /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char)
    ? 1
    : 0.55;
}

function wrapText(text: string, maxUnits: number, maxLines = 2) {
  const chars = Array.from(text);
  const lines: string[] = [];
  let line = '';
  let units = 0;
  let index = 0;
  let truncated = false;
  while (index < chars.length) {
    const char = chars[index]!;
    const width = charWidth(char);
    if (line && units + width > maxUnits) {
      if (lines.length + 1 >= maxLines) {
        truncated = true;
        break;
      }
      lines.push(line);
      line = '';
      units = 0;
    }
    line += char;
    units += width;
    index += 1;
  }
  if (line) lines.push(line);
  if (truncated && lines.length > 0) {
    const last = Array.from(lines[lines.length - 1]!);
    last[last.length - 1] = '…';
    lines[lines.length - 1] = last.join('');
  }
  return lines.length > 0 ? lines : [''];
}

export function LessonDiagram({ diagram }: { diagram: LessonDiagramData }) {
  const rawId = useId();
  const markerId = `lesson-arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const points = diagram.nodes.map((node) => ({
    ...node,
    px: node.x * 8,
    py: node.y * 7.6,
  }));
  const pointMap = new Map(points.map((point) => [point.id, point]));
  const xs = points.flatMap((point) => [point.px - LESSON_NODE_WIDTH / 2, point.px + LESSON_NODE_WIDTH / 2]);
  const ys = points.flatMap((point) => [point.py - LESSON_NODE_HEIGHT / 2, point.py + LESSON_NODE_HEIGHT / 2]);
  const pad = 28;
  const minX = xs.length ? Math.min(...xs) - pad : 0;
  const minY = ys.length ? Math.min(...ys) - pad : 0;
  const width = xs.length ? Math.max(240, Math.max(...xs) - Math.min(...xs) + pad * 2) : 800;
  const height = ys.length ? Math.max(180, Math.max(...ys) - Math.min(...ys) + pad * 2) : 600;

  return (
    <div className="flex flex-col gap-2">
      <div
        className="overflow-x-auto"
        role="region"
        aria-label="レッスンの図（横にスクロールできます）"
        tabIndex={0}
      >
        <svg
          viewBox={`${minX} ${minY} ${width} ${height}`}
          role="img"
          aria-label={diagram.altText}
          className="block h-auto w-full"
          style={{ minWidth: `${LESSON_DIAGRAM_MIN_WIDTH}px` }}
        >
          <title>{diagram.title}</title>
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX={9}
              refY={5}
              markerWidth={6}
              markerHeight={6}
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-muted)" />
            </marker>
          </defs>
          {diagram.edges.map((edge, index) => {
            const from = pointMap.get(edge.from);
            const to = pointMap.get(edge.to);
            if (!from || !to) return null;
            const dx = to.px - from.px;
            const dy = to.py - from.py;
            if (dx === 0 && dy === 0) return null;
            const fromScale =
              1 /
              Math.max(
                Math.abs(dx) / (LESSON_NODE_WIDTH / 2),
                Math.abs(dy) / (LESSON_NODE_HEIGHT / 2),
              );
            const toScale =
              1 /
              Math.max(
                Math.abs(dx) / (LESSON_NODE_WIDTH / 2),
                Math.abs(dy) / (LESSON_NODE_HEIGHT / 2),
              );
            const x1 = from.px + dx * fromScale;
            const y1 = from.py + dy * fromScale;
            const x2 = to.px - dx * toScale;
            const y2 = to.py - dy * toScale;
            const labelLines = edge.label ? wrapText(edge.label, 14, 2) : [];
            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;
            return (
              <g key={`${edge.from}-${edge.to}-${index}`}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="var(--line-strong)"
                  strokeWidth={1.5}
                  strokeDasharray={edge.dashed ? '6 4' : undefined}
                  markerEnd={`url(#${markerId})`}
                />
                {labelLines.length > 0 && (
                  <text
                    x={midX}
                    y={midY - (labelLines.length > 1 ? 12 : 6)}
                    textAnchor="middle"
                    fontSize={LESSON_EDGE_LABEL_FONT_SIZE}
                    fill="var(--text-muted)"
                    stroke="var(--surface)"
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {labelLines.map((line, lineIndex) => (
                      <tspan key={`${line}-${lineIndex}`} x={midX} dy={lineIndex === 0 ? 0 : 14}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                )}
              </g>
            );
          })}
          {points.map((node) => {
            const labelLines = wrapText(node.label, LESSON_LABEL_MAX_UNITS, 3);
            const subLines = node.sublabel
              ? wrapText(
                  node.sublabel,
                  LESSON_SUBLABEL_MAX_UNITS,
                  labelLines.length >= 3 ? 1 : 2,
                )
              : [];
            const isPill = node.kind === 'actor' || node.kind === 'process';
            const mainLineHeight = 14;
            const subLineHeight = 11;
            const gap = 2;
            const total =
              labelLines.length * mainLineHeight +
              (subLines.length > 0 ? gap + subLines.length * subLineHeight : 0);
            const top = -total / 2;
            const labelY = (lineIndex: number) => top + lineIndex * mainLineHeight + 12;
            const subTop = top + labelLines.length * mainLineHeight + gap;
            const subY = (lineIndex: number) => subTop + lineIndex * subLineHeight + 9;
            return (
              <g key={node.id} transform={`translate(${node.px}, ${node.py})`}>
                <rect
                  x={-LESSON_NODE_WIDTH / 2}
                  y={-LESSON_NODE_HEIGHT / 2}
                  width={LESSON_NODE_WIDTH}
                  height={LESSON_NODE_HEIGHT}
                  rx={isPill ? 22 : 10}
                  fill={isPill ? 'var(--surface-subtle)' : 'var(--surface)'}
                  stroke="var(--line-strong)"
                  strokeWidth={1.5}
                />
                {labelLines.map((line, lineIndex) => (
                  <text
                    key={`l-${lineIndex}`}
                    y={labelY(lineIndex)}
                    textAnchor="middle"
                    fontSize={LESSON_LABEL_FONT_SIZE}
                    fontWeight={600}
                    fill="var(--text)"
                  >
                    {line}
                  </text>
                ))}
                {subLines.map((line, lineIndex) => (
                  <text
                    key={`s-${lineIndex}`}
                    y={subY(lineIndex)}
                    textAnchor="middle"
                    fontSize={LESSON_SUBLABEL_FONT_SIZE}
                    fill="var(--text-muted)"
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="text-xs text-muted">
        図は横にスクロールできます。文字を読みやすい幅で表示しています。
      </p>
    </div>
  );
}

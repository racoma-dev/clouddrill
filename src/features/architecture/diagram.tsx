import { useDroppable } from '@dnd-kit/core';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import type { DiagramProblem } from '@/types/content';

export type DiagramNode = DiagramProblem['nodes'][number];
export type DiagramEdge = DiagramProblem['edges'][number];
export type DiagramGroup = DiagramProblem['groups'][number];
export type SlotAssignment = { candidateId: string; label: string };

export const DIAGRAM_NODE_WIDTH = 96;
export const DIAGRAM_NODE_HEIGHT = 64;
export const DIAGRAM_SLOT_PLACEHOLDER = 'ここに配置';
export const DIAGRAM_SLOT_LABEL_MAX_UNITS = 7.2;
export const DIAGRAM_LABEL_MAX_UNITS = 7.2;
export const DIAGRAM_SUBLABEL_MAX_UNITS = 7.6;
export const DIAGRAM_LABEL_FONT_SIZE = 13;
export const DIAGRAM_SUBLABEL_FONT_SIZE = 12;
export const DIAGRAM_EDGE_LABEL_FONT_SIZE = 12;
export const DIAGRAM_GROUP_LABEL_FONT_SIZE = 12;
export const DIAGRAM_MIN_WIDTH = 1000;
const NODE_WIDTH = DIAGRAM_NODE_WIDTH;
const NODE_HEIGHT = DIAGRAM_NODE_HEIGHT;
const SPACE_WIDTH = 0.55;
const ELLIPSIS = '…';
const CLOSING_PUNCTUATION = new Set(Array.from('、。，．・：；？！）」』】〉》〕'));
const OPENING_PUNCTUATION = new Set(Array.from('（「『【〈《〔'));

function charWidth(char: string) {
  return /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char)
    ? 1
    : 0.55;
}

function isWideChar(char: string) {
  return charWidth(char) === 1;
}

type WrapUnit = { text: string; width: number; spaceBefore: boolean };

export function textWidth(text: string) {
  return Array.from(text).reduce((sum, char) => sum + charWidth(char), 0);
}

function splitOverlongToken(token: string, maxUnits: number, spaceBefore: boolean): WrapUnit[] {
  const chars = Array.from(token);
  const units: WrapUnit[] = [];
  let chunk = '';
  let width = 0;
  let first = true;
  for (const char of chars) {
    const charUnits = charWidth(char);
    if (chunk && width + charUnits > maxUnits) {
      units.push({ text: chunk, width, spaceBefore: first ? spaceBefore : false });
      first = false;
      chunk = char;
      width = charUnits;
    } else {
      chunk += char;
      width += charUnits;
    }
  }
  if (chunk) units.push({ text: chunk, width, spaceBefore: first ? spaceBefore : false });
  return units;
}

function tokenizeDiagramText(text: string, maxUnits: number): WrapUnit[] {
  const chars = Array.from(text.trim());
  const units: WrapUnit[] = [];
  let index = 0;
  let pendingSpace = false;
  const pushUnit = (token: string, spaceBefore: boolean) => {
    const width = textWidth(token);
    if (width > maxUnits && Array.from(token).length > 1) {
      units.push(...splitOverlongToken(token, maxUnits, spaceBefore));
    } else {
      units.push({ text: token, width, spaceBefore });
    }
  };
  while (index < chars.length) {
    const char = chars[index]!;
    if (/\s/.test(char)) {
      if (units.length > 0) pendingSpace = true;
      index += 1;
      continue;
    }
    if (isWideChar(char)) {
      let token = char;
      index += 1;
      // Keep closing punctuation attached to the preceding character and opening
      // punctuation attached to the following character so lines do not start or end
      // with dangling punctuation.
      while (index < chars.length && CLOSING_PUNCTUATION.has(chars[index]!)) {
        token += chars[index]!;
        index += 1;
      }
      if (OPENING_PUNCTUATION.has(char) && index < chars.length && isWideChar(chars[index]!)) {
        token += chars[index]!;
        index += 1;
      }
      pushUnit(token, pendingSpace);
      pendingSpace = false;
      continue;
    }
    let token = '';
    while (
      index < chars.length &&
      !/\s/.test(chars[index]!) &&
      !isWideChar(chars[index]!)
    ) {
      token += chars[index]!;
      index += 1;
    }
    if (token) {
      pushUnit(token, pendingSpace);
      pendingSpace = false;
    }
  }
  return units;
}

function widthOfUnits(units: readonly WrapUnit[]) {
  let width = 0;
  units.forEach((unit, index) => {
    if (index > 0 && unit.spaceBefore) width += SPACE_WIDTH;
    width += unit.width;
  });
  return width;
}

function joinUnits(units: readonly WrapUnit[]) {
  let line = '';
  units.forEach((unit, index) => {
    if (index > 0 && unit.spaceBefore) line += ' ';
    line += unit.text;
  });
  return line;
}

export function wrapDiagramText(text: string, maxUnits: number, maxLines = 2, balance = true) {
  const units = tokenizeDiagramText(text, maxUnits);
  const rows: WrapUnit[][] = [[]];
  let rowWidth = 0;
  let overflow = false;
  for (const unit of units) {
    const row = rows[rows.length - 1]!;
    if (row.length === 0) {
      row.push(unit);
      rowWidth = unit.width;
      continue;
    }
    const gap = unit.spaceBefore ? SPACE_WIDTH : 0;
    if (rowWidth + gap + unit.width <= maxUnits) {
      row.push(unit);
      rowWidth += gap + unit.width;
    } else if (rows.length >= maxLines) {
      overflow = true;
      break;
    } else {
      rows.push([unit]);
      rowWidth = unit.width;
    }
  }

  // Avoid an orphaned short last line when both lines fit comfortably (for example
  // "Amazon Route" / "53"). Move trailing words down while the second line stays
  // within bounds and shorter than the first.
  if (balance && !overflow && rows.length === 2) {
    const [first, second] = rows as [WrapUnit[], WrapUnit[]];
    while (first.length > 1) {
      const firstWidth = widthOfUnits(first);
      const secondWidth = widthOfUnits(second);
      if (secondWidth >= firstWidth * 0.75) break;
      const candidate = first[first.length - 1]!;
      const candidateSecond = [candidate, ...second];
      if (widthOfUnits(candidateSecond) > maxUnits) break;
      first.pop();
      second.unshift(candidate);
    }
  }

  if (overflow && rows.length > 0) {
    const last = rows[rows.length - 1]!;
    const ellipsisWidth = charWidth(ELLIPSIS);
    while (last.length > 1 && widthOfUnits(last) + ellipsisWidth > maxUnits) {
      last.pop();
    }
    if (last.length === 1 && widthOfUnits(last) + ellipsisWidth > maxUnits) {
      const unit = last[0]!;
      let chars = Array.from(unit.text);
      while (chars.length > 1 && textWidth(chars.join('')) + ellipsisWidth > maxUnits) {
        chars = chars.slice(0, -1);
      }
      const truncated = chars.join('');
      last[0] = { ...unit, text: truncated, width: textWidth(truncated) };
    }
    last.push({ text: ELLIPSIS, width: ellipsisWidth, spaceBefore: false });
  }

  const lines = rows.map(joinUnits);
  return lines.length > 0 ? lines : [''];
}

const IMPROVED_PREFIX = '改善後の構成。';

export function diagramAccessibleLabel(
  altText: string,
  nodes: readonly DiagramNode[],
  edges: readonly DiagramEdge[],
) {
  if (!altText.startsWith(IMPROVED_PREFIX)) return altText;
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const nodeLabels = nodes.map((node) => node.label).join('、');
  const connections = edges.map((edge) => {
    const from = nodeMap.get(edge.from)?.label ?? edge.from;
    const to = nodeMap.get(edge.to)?.label ?? edge.to;
    const details = [edge.label, edge.dashed ? '破線' : undefined].filter(Boolean).join('・');
    return `${from}から${to}${details ? `（${details}）` : ''}`;
  });
  return `${IMPROVED_PREFIX}ノードは${nodeLabels || 'なし'}。接続は${
    connections.length > 0 ? connections.join('、') : 'なし'
  }。`;
}

function computeBounds(
  nodes: readonly DiagramNode[],
  groups: readonly DiagramGroup[],
): { x: number; y: number; width: number; height: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const node of nodes) {
    xs.push(node.x - NODE_WIDTH / 2, node.x + NODE_WIDTH / 2);
    ys.push(node.y - NODE_HEIGHT / 2, node.y + NODE_HEIGHT / 2);
  }
  for (const group of groups) {
    if (group.x === undefined || group.y === undefined) continue;
    if (group.width === undefined || group.height === undefined) continue;
    xs.push(group.x, group.x + group.width);
    ys.push(group.y, group.y + group.height);
  }
  if (xs.length === 0 || ys.length === 0) return { x: 0, y: 0, width: 800, height: 420 };
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const pad = 26;
  return {
    x: minX - pad,
    y: minY - pad,
    width: Math.max(200, maxX - minX + pad * 2),
    height: Math.max(140, maxY - minY + pad * 2),
  };
}

const GROUP_DASH: Record<string, string | undefined> = {
  public: '7 4',
  private: '2 4',
  vpc: undefined,
  region: '12 4',
  onprem: '4 4',
};
const GROUP_LABEL_INSET = 3;
const GROUP_LABEL_GLYPH_PADDING = 2;
const GROUP_LABEL_LINE_HEIGHT = 12;
const FONT_WIDTH_ALLOWANCE = 1.15;
const GROUP_LABEL_FONT_WIDTH = DIAGRAM_GROUP_LABEL_FONT_SIZE * FONT_WIDTH_ALLOWANCE;

type LabelBounds = { x: number; y: number; width: number; height: number };

function edgePath(
  from: DiagramNode,
  to: DiagramNode,
): { x1: number; y1: number; x2: number; y2: number } | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  const fromScale = 1 / Math.max(Math.abs(dx) / (NODE_WIDTH / 2), Math.abs(dy) / (NODE_HEIGHT / 2));
  const toScale = 1 / Math.max(Math.abs(dx) / (NODE_WIDTH / 2), Math.abs(dy) / (NODE_HEIGHT / 2));
  return {
    x1: from.x + dx * fromScale,
    y1: from.y + dy * fromScale,
    x2: to.x - dx * toScale,
    y2: to.y - dy * toScale,
  };
}

function EdgeView({
  edge,
  from,
  to,
  markerId,
  groupLabelBounds,
}: {
  edge: DiagramEdge;
  from: DiagramNode;
  to: DiagramNode;
  markerId: string;
  groupLabelBounds: readonly LabelBounds[];
}) {
  const points = edgePath(from, to);
  if (!points) return null;
  const horizontalGap = Math.abs(to.x - from.x) - NODE_WIDTH;
  const verticalGap = Math.abs(to.y - from.y) - NODE_HEIGHT;
  const horizontal = horizontalGap / NODE_WIDTH >= verticalGap / NODE_HEIGHT;
  const nodeClearance = 1.5;
  const labelPadding = 8;
  const fontWidth = DIAGRAM_EDGE_LABEL_FONT_SIZE * FONT_WIDTH_ALLOWANCE;
  const maxUnits = horizontal
    ? Math.max(1, Math.min(14, (horizontalGap - 2 * nodeClearance - labelPadding) / fontWidth))
    : 14;
  const labelLines = edge.label
    ? wrapDiagramText(edge.label, maxUnits, Number.POSITIVE_INFINITY, false)
    : [];
  const midX = (points.x1 + points.x2) / 2;
  const midY = (points.y1 + points.y2) / 2;
  const lineHeight = 14;
  const labelHeight = labelLines.length * lineHeight + 4;
  const labelWidth = Math.max(0, ...labelLines.map(textWidth)) * fontWidth + labelPadding;
  const labelLeft = midX - labelWidth / 2;
  const preferredTop = midY - labelHeight - 1;
  let labelTop = horizontal
    ? preferredTop
    : Math.max(preferredTop, Math.min(from.y, to.y) + NODE_HEIGHT / 2 + nodeClearance);
  if (horizontal && labelLines.length > 0) {
    // The horizontal gap keeps the label clear of both endpoints as it moves up.
    for (const group of groupLabelBounds) {
      if (
        labelLeft < group.x + group.width &&
        labelLeft + labelWidth > group.x &&
        labelTop < group.y + group.height &&
        labelTop + labelHeight > group.y
      ) {
        labelTop = group.y - labelHeight - 1;
      }
    }
  }
  return (
    <g>
      <line
        x1={points.x1}
        y1={points.y1}
        x2={points.x2}
        y2={points.y2}
        stroke="var(--line-strong)"
        strokeWidth={1.5}
        strokeDasharray={edge.dashed ? '6 4' : undefined}
        markerEnd={`url(#${markerId})`}
      />
      {labelLines.length > 0 && (
        <g pointerEvents="none">
          <rect
            x={labelLeft}
            y={labelTop}
            width={labelWidth}
            height={labelHeight}
            rx={labelHeight / 2}
            fill="var(--surface)"
          />
          <text
            textAnchor="middle"
            fontSize={DIAGRAM_EDGE_LABEL_FONT_SIZE}
            fill="var(--text-muted)"
          >
            {labelLines.map((line, index) => (
              <tspan key={index} x={midX} y={labelTop + 13 + index * lineHeight}>
                {line}
              </tspan>
            ))}
          </text>
        </g>
      )}
    </g>
  );
}

function NodeShape({
  node,
  mainLabel,
  subLabel,
  assigned,
  highlight,
  interactive,
  isOver,
  onActivate,
  nodeRef,
}: {
  node: DiagramNode;
  mainLabel: string;
  subLabel?: string;
  assigned: boolean;
  highlight: boolean;
  interactive: boolean;
  isOver: boolean;
  onActivate?: () => void;
  nodeRef?: (element: SVGGElement | null) => void;
}) {
  const isActor = node.kind === 'user' || node.kind === 'actor' || node.kind === 'internet';
  const isSlot = node.kind === 'slot';
  const dashed = isSlot && !assigned && !highlight;
  const emphasized = highlight || isOver;
  const stroke = emphasized ? 'var(--accent)' : 'var(--line-strong)';
  const showPlaceholder = interactive && !assigned;
  const labelLines = wrapDiagramText(
    mainLabel,
    showPlaceholder ? DIAGRAM_SLOT_LABEL_MAX_UNITS : DIAGRAM_LABEL_MAX_UNITS,
    assigned ? 3 : 2,
  );
  // The slot description is rendered in full below the diagram, so an unplaced
  // slot only shows its label and drop hint. This keeps long sublabels from
  // overflowing or clipping inside the dashed node frame.
  const subLines =
    !showPlaceholder && subLabel
      ? wrapDiagramText(subLabel, DIAGRAM_SUBLABEL_MAX_UNITS, labelLines.length >= 3 ? 1 : 2)
      : [];

  let labelYs: number[];
  let subYs: number[];
  let placeholderY: number | null = null;
  if (showPlaceholder) {
    const labelLineHeight = 15;
    const placeholderLineHeight = 12;
    const gap = 3;
    const total = labelLines.length * labelLineHeight + gap + placeholderLineHeight;
    const top = -total / 2;
    labelYs = labelLines.map((_, index) => top + index * labelLineHeight + 13);
    placeholderY = top + labelLines.length * labelLineHeight + gap + 10;
  } else {
    const mainLineHeight = 15;
    const subLineHeight = 12;
    const subGap = 3;
    const total =
      labelLines.length * mainLineHeight +
      (subLines.length > 0 ? subGap + subLines.length * subLineHeight : 0);
    const top = -total / 2;
    labelYs = labelLines.map((_, index) => top + index * mainLineHeight + 13);
    const subTop = top + labelLines.length * mainLineHeight + subGap;
    subYs = subLines.map((_, index) => subTop + index * subLineHeight + 10);
  }

  const handleKeyDown = (event: KeyboardEvent<SVGGElement>) => {
    if (!onActivate) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      onActivate();
    }
  };

  return (
    <g
      ref={nodeRef}
      transform={`translate(${node.x}, ${node.y})`}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        interactive
          ? `${node.label}: ${assigned ? mainLabel : '未配置'}${!assigned && subLabel ? `（${subLabel}）` : ''}`
          : `${node.label}${subLabel ? `（${subLabel}）` : ''}`
      }
      onClick={interactive ? onActivate : undefined}
      onKeyDown={interactive ? handleKeyDown : undefined}
      className={interactive ? 'cursor-pointer' : undefined}
      style={interactive ? { outlineOffset: 2 } : undefined}
    >
      <rect
        x={-NODE_WIDTH / 2}
        y={-NODE_HEIGHT / 2}
        width={NODE_WIDTH}
        height={NODE_HEIGHT}
        rx={isActor ? 24 : 10}
        fill={assigned || isActor ? 'var(--surface-subtle)' : 'var(--surface)'}
        stroke={stroke}
        strokeWidth={emphasized ? 2.5 : 1.5}
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      {highlight && (
        <g pointerEvents="none">
          <rect
            x={-16}
            y={NODE_HEIGHT / 2 + 4}
            width={32}
            height={18}
            rx={9}
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth={1}
          />
          <text
            y={NODE_HEIGHT / 2 + 17}
            textAnchor="middle"
            fontSize={12}
            fontWeight={600}
            fill="var(--accent)"
          >
            対象
          </text>
        </g>
      )}
      {labelLines.map((line, index) => (
        <text
          key={`label-${index}`}
          y={labelYs[index] ?? 0}
          textAnchor="middle"
          fontSize={DIAGRAM_LABEL_FONT_SIZE}
          fontWeight={600}
          fill="var(--text)"
          pointerEvents="none"
        >
          {line}
        </text>
      ))}
      {subLines.map((line, index) => (
        <text
          key={`sub-${index}`}
          y={subYs[index] ?? 0}
          textAnchor="middle"
          fontSize={DIAGRAM_SUBLABEL_FONT_SIZE}
          fill="var(--text-muted)"
          pointerEvents="none"
        >
          {line}
        </text>
      ))}
      {showPlaceholder && placeholderY !== null && (
        <text
          y={placeholderY}
          textAnchor="middle"
          fontSize={DIAGRAM_SUBLABEL_FONT_SIZE}
          fill="var(--text-muted)"
          pointerEvents="none"
        >
          {DIAGRAM_SLOT_PLACEHOLDER}
        </text>
      )}
    </g>
  );
}

function DroppableSlotNode({
  slotId,
  children,
}: {
  slotId: string;
  children: (props: {
    nodeRef: (element: SVGGElement | null) => void;
    isOver: boolean;
  }) => ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot:${slotId}`, data: { slotId } });
  const ref = (element: SVGGElement | null) => {
    setNodeRef(element as unknown as HTMLElement | null);
  };
  return <>{children({ nodeRef: ref, isOver })}</>;
}

export function ArchitectureDiagram({
  altText,
  nodes,
  edges,
  groups,
  assignments,
  labelOverrides,
  onSlotActivate,
  droppableSlots = false,
}: {
  altText: string;
  nodes: readonly DiagramNode[];
  edges: readonly DiagramEdge[];
  groups: readonly DiagramGroup[];
  assignments?: Record<string, SlotAssignment | undefined>;
  labelOverrides?: Record<string, string>;
  onSlotActivate?: (slotId: string) => void;
  droppableSlots?: boolean;
}) {
  const rawId = useId();
  const markerId = `arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [zoom, setZoom] = useState(1);
  const bounds = computeBounds(nodes, groups);
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const sortedGroups = groups
    .flatMap((group) => {
      const { x, y, width, height } = group;
      if (x === undefined || y === undefined || width === undefined || height === undefined)
        return [];
      return [{ ...group, x, y, width, height }];
    })
    .sort((a, b) => b.width * b.height - a.width * a.height);
  const groupLabels = sortedGroups.map((group) => {
    const x = group.x + GROUP_LABEL_INSET;
    const width = Math.max(0, group.width - 2 * GROUP_LABEL_INSET);
    // Leave room for wider glyphs in the platform's fallback font.
    const lines = wrapDiagramText(
      group.label,
      (width - 2 * GROUP_LABEL_GLYPH_PADDING) / GROUP_LABEL_FONT_WIDTH,
      2,
      false,
    );
    return { group, x, width, lines };
  });
  const groupLabelBounds = groupLabels
    .map(({ group, x, lines }) => ({
      x: x + GROUP_LABEL_GLYPH_PADDING,
      y: group.y,
      width: Math.max(...lines.map(textWidth)) * GROUP_LABEL_FONT_WIDTH,
      height: 4 + lines.length * GROUP_LABEL_LINE_HEIGHT,
    }))
    .sort((a, b) => b.y - a.y);
  const hasInteractiveSlots = nodes.some(
    (node) => node.kind === 'slot' && !!node.slotId && !!onSlotActivate,
  );
  const accessibleLabel = diagramAccessibleLabel(altText, nodes, edges);

  const renderNode = (node: DiagramNode) => {
    const slotId = node.slotId;
    const assignment = slotId ? assignments?.[slotId] : undefined;
    const override = labelOverrides?.[node.id];
    const mainLabel = assignment?.label ?? override ?? node.label;
    const subLabel = assignment ? node.label : node.sublabel;
    const interactive = !!(slotId && onSlotActivate);
    const content = (extra?: {
      nodeRef?: (element: SVGGElement | null) => void;
      isOver?: boolean;
    }) => (
      <NodeShape
        node={node}
        mainLabel={mainLabel}
        subLabel={subLabel}
        assigned={!!assignment}
        highlight={!!node.highlight}
        interactive={interactive}
        isOver={extra?.isOver ?? false}
        onActivate={slotId && onSlotActivate ? () => onSlotActivate(slotId) : undefined}
        nodeRef={extra?.nodeRef}
      />
    );
    if (slotId && droppableSlots) {
      return (
        <DroppableSlotNode key={node.id} slotId={slotId}>
          {({ nodeRef, isOver }) => content({ nodeRef, isOver })}
        </DroppableSlotNode>
      );
    }
    return <g key={node.id}>{content()}</g>;
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="tnum font-mono text-xs text-muted" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <IconButton
          label="図を拡大"
          disabled={zoom >= 2.5}
          onClick={() => setZoom((value) => Math.min(2.5, Math.round((value + 0.25) * 100) / 100))}
        >
          <ZoomIn aria-hidden className="size-4" />
        </IconButton>
        <IconButton
          label="図を縮小"
          disabled={zoom <= 1}
          onClick={() => setZoom((value) => Math.max(1, Math.round((value - 0.25) * 100) / 100))}
        >
          <ZoomOut aria-hidden className="size-4" />
        </IconButton>
        <Button size="sm" onClick={() => setZoom(1)} disabled={zoom === 1}>
          <RotateCcw aria-hidden className="size-4" />
          リセット
        </Button>
      </div>
      <p className="text-xs text-muted">
        図は横にスクロールできます。文字が小さいときは拡大ボタンも使えます。
      </p>
      <div
        className="overflow-auto rounded-md border bg-surface"
        role="region"
        aria-label="構成図（横にスクロールできます）"
        tabIndex={0}
      >
        <div style={{ width: `${zoom * 100}%` }} className="mx-auto">
          <svg
            viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
            role={hasInteractiveSlots ? 'group' : 'img'}
            aria-label={accessibleLabel}
            className="block h-auto w-full"
            style={{
              minWidth: `${Math.round(Math.max(DIAGRAM_MIN_WIDTH, bounds.width) * zoom)}px`,
            }}
          >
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
            {sortedGroups.map((group) => (
              <rect
                key={group.id}
                x={group.x}
                y={group.y}
                width={group.width}
                height={group.height}
                rx={8}
                fill="var(--surface-subtle)"
                fillOpacity={0.35}
                stroke="var(--line-strong)"
                strokeWidth={1.5}
                strokeDasharray={GROUP_DASH[group.tone ?? 'default']}
              />
            ))}
            {edges.map((edge, index) => {
              const from = nodeMap.get(edge.from);
              const to = nodeMap.get(edge.to);
              if (!from || !to) return null;
              return (
                <EdgeView
                  key={edge.id ?? `${edge.from}-${edge.to}-${index}`}
                  edge={edge}
                  from={from}
                  to={to}
                  markerId={markerId}
                  groupLabelBounds={groupLabelBounds}
                />
              );
            })}
            {groupLabels.map(({ group, x, width, lines }) => (
              <svg
                key={group.id}
                aria-label={group.label}
                x={x}
                y={group.y}
                width={width}
                height={Math.min(30, group.height)}
                overflow="hidden"
              >
                <text
                  fontSize={DIAGRAM_GROUP_LABEL_FONT_SIZE}
                  fontWeight={600}
                  fill="var(--text-muted)"
                >
                  {lines.map((line, index) => (
                    <tspan
                      key={index}
                      x={GROUP_LABEL_GLYPH_PADDING}
                      y={13 + index * GROUP_LABEL_LINE_HEIGHT}
                    >
                      {line}
                    </tspan>
                  ))}
                </text>
              </svg>
            ))}
            {nodes.map(renderNode)}
          </svg>
        </div>
      </div>
    </div>
  );
}

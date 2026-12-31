import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ArchitectureDiagram,
  DIAGRAM_NODE_HEIGHT,
  DIAGRAM_NODE_WIDTH,
  DIAGRAM_SLOT_PLACEHOLDER,
  diagramAccessibleLabel,
  textWidth,
  wrapDiagramText,
  type DiagramNode,
} from '../../src/features/architecture/diagram';
import { loadContentCatalog } from '../../src/services/content/loader';

afterEach(cleanup);

describe('diagram text wrapping', () => {
  it('prefers word boundaries over splitting English words and numbers', () => {
    expect(wrapDiagramText('Amazon Route 53', 8.2, 2)).toEqual(['Amazon', 'Route 53']);
    expect(wrapDiagramText('Amazon CloudFront', 8.2, 2)).toEqual(['Amazon', 'CloudFront']);
    expect(wrapDiagramText('Amazon DynamoDB', 8.2, 2)).toEqual(['Amazon', 'DynamoDB']);
  });

  it('uses three lines for long assigned slot labels without losing words', () => {
    const lines = wrapDiagramText('Application Load Balancer (ALB)', 8.2, 3);
    expect(lines).toEqual(['Application', 'Load Balancer', '(ALB)']);
  });

  it('truncates at a token boundary with an ellipsis when lines run out', () => {
    const lines = wrapDiagramText('Application Load Balancer (ALB)', 8.2, 2);
    expect(lines).toEqual(['Application', 'Load Balancer…']);
  });
});

describe('diagram accessibility labels', () => {
  const nodes: DiagramNode[] = [
    { id: 'user', label: 'ユーザー', x: 0, y: 0, kind: 'user' },
    { id: 'rds-primary', label: 'RDS プライマリ', x: 120, y: 0, kind: 'aws' },
  ];
  const edges = [{ from: 'user', to: 'rds-primary', label: 'DB 接続' }];

  it('describes the improved graph instead of appending the old diagram text', () => {
    const label = diagramAccessibleLabel(
      '改善後の構成。現状の図ではユーザーが EC2 に接続する。',
      nodes,
      edges,
    );
    expect(label).not.toContain('現状の図では');
    expect(label).toContain('改善後の構成。');
    expect(label).toContain('ユーザー');
    expect(label).toContain('RDS プライマリ');
    expect(label).toContain('DB 接続');
  });

  it('keeps the provided text for other diagram views', () => {
    expect(diagramAccessibleLabel('現状の構成図です。', nodes, edges)).toBe('現状の構成図です。');
  });
});

describe('diagram node geometry', () => {
  it('keeps all 12 bundled diagrams free of node overlaps', async () => {
    const catalog = await loadContentCatalog();
    const diagrams = catalog.architectures;
    expect(diagrams).toHaveLength(12);

    const overlaps: string[] = [];
    for (const problem of diagrams) {
      const sets: [string, readonly DiagramNode[]][] = [['current', problem.nodes]];
      if ('improvedNodes' in problem) sets.push(['improved', problem.improvedNodes]);
      for (const [kind, nodes] of sets) {
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const a = nodes[i]!;
            const b = nodes[j]!;
            if (
              Math.abs(a.x - b.x) < DIAGRAM_NODE_WIDTH &&
              Math.abs(a.y - b.y) < DIAGRAM_NODE_HEIGHT
            ) {
              overlaps.push(`${problem.id}:${kind}:${a.id}-${b.id}`);
            }
          }
        }
      }
    }
    expect(overlaps).toEqual([]);
  });

  it('keeps unplaced slot labels and drop hints inside the dashed frame across all 12 diagrams', async () => {
    const catalog = await loadContentCatalog();
    const diagrams = catalog.architectures;
    expect(diagrams).toHaveLength(12);

    let checkedSlots = 0;
    for (const problem of diagrams) {
      const slotNodes = problem.nodes.filter((node) => node.kind === 'slot');
      if (slotNodes.length === 0) continue;
      const { container, unmount } = render(
        createElement(ArchitectureDiagram, {
          altText: problem.altText,
          nodes: problem.nodes,
          edges: problem.edges,
          groups: problem.groups,
          onSlotActivate: () => {},
        }),
      );
      const labelled = Array.from(container.querySelectorAll('g[aria-label]'));
      for (const node of slotNodes) {
        checkedSlots += 1;
        const group = labelled.find((element) => {
          const aria = element.getAttribute('aria-label') ?? '';
          return (
            (node.slotId ? aria.startsWith(`${node.label}: 未配置`) : false) ||
            aria === `${node.label}（${node.sublabel ?? ''}）`
          );
        });
        expect(group, `${problem.id}:${node.id}`).toBeDefined();
        const texts = Array.from(group!.querySelectorAll('text'));
        const content = texts.map((text) => text.textContent ?? '').join('');
        expect(content).toContain(node.label);
        if (node.slotId) {
          expect(content).toContain(DIAGRAM_SLOT_PLACEHOLDER);
          if (node.sublabel) expect(content).not.toContain(node.sublabel);
        } else if (node.sublabel) {
          expect(content).toContain(node.sublabel);
        }

        for (const text of texts) {
          const value = text.textContent ?? '';
          // The highlighted-target badge intentionally sits below the node frame.
          if (value === '対象') continue;
          const fontSize = Number(text.getAttribute('font-size'));
          expect(fontSize, `${problem.id}:${node.id}:${value}`).not.toBeNaN();
          const y = Number(text.getAttribute('y'));
          expect(y, `${problem.id}:${node.id}:${value}`).not.toBeNaN();
          expect(y - fontSize, `${problem.id}:${node.id}:${value}`).toBeGreaterThanOrEqual(
            -DIAGRAM_NODE_HEIGHT / 2 + 1,
          );
          expect(y + fontSize * 0.25, `${problem.id}:${node.id}:${value}`).toBeLessThanOrEqual(
            DIAGRAM_NODE_HEIGHT / 2 - 1,
          );
          expect(
            textWidth(value) * fontSize,
            `${problem.id}:${node.id}:${value}`,
          ).toBeLessThanOrEqual(DIAGRAM_NODE_WIDTH - 2);
        }
      }
      unmount();
    }
    expect(checkedSlots).toBe(12);
  });
});

describe('diagram group and edge labels', () => {
  it('keeps group and edge labels readable in every current and improved diagram', async () => {
    const { architectures } = await loadContentCatalog();
    expect(architectures).toHaveLength(12);
    expect(
      architectures.filter((problem) => 'improvedNodes' in problem).map(({ id }) => id),
    ).toEqual(['diag-010', 'diag-011', 'diag-012']);

    for (const problem of architectures) {
      const graphs = [{ kind: 'current', nodes: problem.nodes, edges: problem.edges }];
      if ('improvedNodes' in problem) {
        graphs.push({ kind: 'improved', nodes: problem.improvedNodes, edges: problem.improvedEdges });
      }
      for (const { kind, nodes, edges } of graphs) {
        const graph = `${problem.id}:${kind}`;
        const { container, unmount } = render(
          createElement(ArchitectureDiagram, {
            altText: problem.altText,
            nodes,
            edges,
            groups: problem.groups,
          }),
        );
        const svg = container.querySelector('svg[viewBox][aria-label]') as SVGSVGElement;
        const [viewX, viewY, viewWidth, viewHeight] = svg
          .getAttribute('viewBox')!
          .split(' ')
          .map(Number);
        const minimumScale = parseFloat(svg.style.minWidth) / viewWidth!;
        const layers = Array.from(svg.children);
        const outlines = layers.filter((element) => element.localName === 'rect');
        const edgeViews = layers.filter((element) => element.firstElementChild?.localName === 'line');
        const nodeViews = layers.filter((element) =>
          element.firstElementChild?.hasAttribute('transform'),
        );
        const labels = layers.filter((element) => element.localName === 'svg');
        expect(outlines).toHaveLength(problem.groups.length);
        expect(labels).toHaveLength(problem.groups.length);
        expect(edgeViews).toHaveLength(edges.length);
        expect(nodeViews).toHaveLength(nodes.length);
        expect(layers).toEqual([layers[0], ...outlines, ...edgeViews, ...labels, ...nodeViews]);

        const groupTextBounds: { x: number; y: number; width: number; height: number }[] = [];
        for (const group of problem.groups) {
          const name = `${graph}:${group.id}`;
          const viewport = labels.find(
            (element) => element.getAttribute('aria-label') === group.label,
          );
          expect(viewport, name).toBeDefined();
          const labelLeft = Number(viewport?.getAttribute('x'));
          const labelTop = Number(viewport?.getAttribute('y'));
          const labelWidth = Number(viewport?.getAttribute('width'));
          const labelHeight = Number(viewport?.getAttribute('height'));
          expect(labelLeft).toBeGreaterThan(group.x!);
          expect(labelLeft + labelWidth).toBeLessThan(group.x! + group.width!);

          const label = viewport!.querySelector('text')!;
          const fontSize = Number(label.getAttribute('font-size'));
          expect(fontSize * minimumScale, name).toBeGreaterThanOrEqual(12);
          const lines = Array.from(label.querySelectorAll('tspan'));
          expect(label.textContent?.replace(/\s/g, ''), name).toBe(group.label.replace(/\s/g, ''));
          for (const line of lines) {
            const x = Number(line.getAttribute('x'));
            const y = Number(line.getAttribute('y'));
            const width = textWidth(line.textContent ?? '') * fontSize;
            expect(x).toBeGreaterThan(0);
            expect(x + width, name).toBeLessThan(labelWidth);
            expect(y - fontSize, name).toBeGreaterThanOrEqual(0);
            expect(y + fontSize * 0.25, name).toBeLessThanOrEqual(labelHeight);
            groupTextBounds.push({
              x: labelLeft + x,
              y: labelTop + y - fontSize,
              width,
              height: fontSize * 1.25,
            });
          }
        }

        edges.forEach((edge, index) => {
          if (!edge.label) return;
          const name = `${graph}:${edge.from}-${edge.to}`;
          const label = edgeViews[index]!.querySelector('text')!;
          expect(label.textContent?.replace(/\s/g, ''), name).toBe(edge.label.replace(/\s/g, ''));
          const fontSize = Number(label.getAttribute('font-size'));
          expect(fontSize * minimumScale, name).toBeGreaterThanOrEqual(12);
          const pill = label.previousElementSibling!;
          const x = Number(pill.getAttribute('x'));
          const y = Number(pill.getAttribute('y'));
          const width = Number(pill.getAttribute('width'));
          const height = Number(pill.getAttribute('height'));
          expect(x, name).toBeGreaterThanOrEqual(viewX!);
          expect(y, name).toBeGreaterThanOrEqual(viewY!);
          expect(x + width, name).toBeLessThanOrEqual(viewX! + viewWidth!);
          expect(y + height, name).toBeLessThanOrEqual(viewY! + viewHeight!);
          const from = nodes.find(({ id }) => id === edge.from)!;
          const to = nodes.find(({ id }) => id === edge.to)!;
          if (from.y === to.y) {
            const gapStart = Math.min(from.x, to.x) + DIAGRAM_NODE_WIDTH / 2;
            const gapEnd = Math.max(from.x, to.x) - DIAGRAM_NODE_WIDTH / 2;
            expect(x, name).toBeGreaterThanOrEqual(gapStart);
            expect(x + width, name).toBeLessThanOrEqual(gapEnd);
          }
          for (const line of label.querySelectorAll('tspan')) {
            expect(textWidth(line.textContent ?? '') * fontSize, name).toBeLessThan(width);
          }
          for (const node of nodes) {
            const overlaps =
              x < node.x + DIAGRAM_NODE_WIDTH / 2 &&
              x + width > node.x - DIAGRAM_NODE_WIDTH / 2 &&
              y < node.y + DIAGRAM_NODE_HEIGHT / 2 &&
              y + height > node.y - DIAGRAM_NODE_HEIGHT / 2;
            expect(overlaps, `${name} overlaps ${node.id}`).toBe(false);
          }
          for (const group of groupTextBounds) {
            const overlaps =
              x < group.x + group.width &&
              x + width > group.x &&
              y < group.y + group.height &&
              y + height > group.y;
            expect(overlaps, `${name} overlaps a group label`).toBe(false);
          }
        });
        unmount();
      }
    }
  });

  it('renders a surface-colored pill behind each diagonal HTTP label in diag-001', async () => {
    const { architectures } = await loadContentCatalog();
    const problem = architectures.find(({ id }) => id === 'diag-001')!;
    const { container } = render(createElement(ArchitectureDiagram, {
      altText: problem.altText,
      nodes: problem.nodes,
      edges: problem.edges,
      groups: problem.groups,
    }));
    const labels = Array.from(container.querySelectorAll('tspan')).filter(({ textContent }) => textContent === 'HTTP');
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      const pill = label.parentElement?.previousElementSibling;
      expect(pill?.tagName).toBe('rect');
      expect(pill?.getAttribute('fill')).toBe('var(--surface)');
      expect(Number(pill?.getAttribute('rx'))).toBeGreaterThan(0);
    }
  });
});

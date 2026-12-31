import type { ReactNode } from 'react';

const INLINE_PATTERN =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\[[^\]\n]+\]\([^)\s]+\))/g;

function isSafeHttpsUrl(url: string) {
  if (!url.startsWith('https://')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/** Markdown のインライン記法を React 要素へ変換する。HTML は解釈しない。 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let matchIndex = 0;
  for (const match of text.matchAll(INLINE_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) nodes.push(text.slice(cursor, index));
    const token = match[0];
    const key = `${keyPrefix}-${matchIndex++}`;
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code key={key} className="rounded-sm bg-subtle px-1 py-0.5 font-mono text-sm">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**') && token.length > 4) ||
      (token.startsWith('__') && token.endsWith('__') && token.length > 4)
    ) {
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInline(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (link) {
        const [, label, url] = link;
        if (url && isSafeHttpsUrl(url)) {
          nodes.push(
            <a
              key={key}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-accent underline underline-offset-2 hover:text-accent-hover"
            >
              {renderInline(label ?? url, key)}
            </a>,
          );
        } else {
          nodes.push(
            <span key={key} className="break-words">
              {label}
              <span className="ml-1 text-xs text-muted">（https:// のリンクのみ開けます）</span>
            </span>,
          );
        }
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }
    cursor = index + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes.length > 0 ? nodes : [text];
}

const UNORDERED = /^\s*[-*+]\s+(.*)$/;
const ORDERED = /^\s*(\d+)[.)]\s+(.*)$/;
const HEADING = /^(#{1,4})\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const HR = /^(?:-{3,}|\*{3,}|_{3,})$/;
const FENCE = /^```/;

function startsBlock(line: string) {
  const trimmed = line.trim();
  return (
    trimmed === '' ||
    FENCE.test(trimmed) ||
    HEADING.test(trimmed) ||
    HR.test(trimmed) ||
    QUOTE.test(line) ||
    UNORDERED.test(line) ||
    ORDERED.test(line)
  );
}

const headings = [
  { Tag: 'h2' as const, className: 'mt-2 text-xl font-semibold' },
  { Tag: 'h3' as const, className: 'mt-2 text-lg font-semibold' },
  { Tag: 'h4' as const, className: 'mt-1 text-base font-semibold' },
  { Tag: 'h5' as const, className: 'mt-1 text-sm font-semibold' },
];

/**
 * 学習ノート用の安全な Markdown プレビュー。
 * dangerouslySetInnerHTML を使わず、見出し・太字・コード・リスト・引用・https リンクだけを
 * React 要素として組み立てる。HTML タグや script はすべて文字列として表示する。
 */
export function SafeMarkdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let blockKey = 0;
  while (index < lines.length) {
    const line = lines[index]!;
    const trimmed = line.trim();
    const key = `block-${blockKey++}`;
    if (trimmed === '') {
      index++;
      continue;
    }
    if (FENCE.test(trimmed)) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !FENCE.test(lines[index]!.trim())) {
        code.push(lines[index]!);
        index++;
      }
      if (index < lines.length) index++;
      blocks.push(
        <pre key={key} className="overflow-x-auto rounded-sm border bg-subtle p-3 text-sm">
          <code className="font-mono">{code.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const heading = HEADING.exec(trimmed);
    if (heading) {
      const level = heading[1]!.length;
      const { Tag, className } = headings[Math.min(level - 1, headings.length - 1)]!;
      blocks.push(
        <Tag key={key} className={className}>
          {renderInline(heading[2]!.trim(), key)}
        </Tag>,
      );
      index++;
      continue;
    }
    if (HR.test(trimmed)) {
      blocks.push(<hr key={key} className="my-2" />);
      index++;
      continue;
    }
    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (index < lines.length && QUOTE.test(lines[index]!)) {
        quoted.push(QUOTE.exec(lines[index]!)![1] ?? '');
        index++;
      }
      blocks.push(
        <blockquote key={key} className="border-l-2 border-line-strong pl-4 text-muted">
          {renderInline(quoted.join('\n'), key)}
        </blockquote>,
      );
      continue;
    }
    if (UNORDERED.test(line)) {
      const items: string[] = [];
      while (index < lines.length && UNORDERED.test(lines[index]!)) {
        items.push(UNORDERED.exec(lines[index]!)![1] ?? '');
        index++;
      }
      blocks.push(
        <ul key={key} className="list-disc space-y-1 pl-6">
          {items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`}>{renderInline(item, `${key}-${itemIndex}`)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (ORDERED.test(line)) {
      const items: string[] = [];
      let start = 1;
      let first = true;
      while (index < lines.length && ORDERED.test(lines[index]!)) {
        const parsed = ORDERED.exec(lines[index]!)!;
        if (first) {
          start = Number(parsed[1]) || 1;
          first = false;
        }
        items.push(parsed[2] ?? '');
        index++;
      }
      blocks.push(
        <ol key={key} start={start} className="list-decimal space-y-1 pl-6">
          {items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`}>{renderInline(item, `${key}-${itemIndex}`)}</li>
          ))}
        </ol>,
      );
      continue;
    }
    const paragraph: string[] = [line];
    index++;
    while (index < lines.length && !startsBlock(lines[index]!)) {
      paragraph.push(lines[index]!);
      index++;
    }
    blocks.push(
      <p key={key} className="whitespace-pre-wrap">
        {renderInline(paragraph.join('\n'), key)}
      </p>,
    );
  }
  return <div className="flex max-w-[46em] flex-col gap-3 break-words text-base">{blocks}</div>;
}

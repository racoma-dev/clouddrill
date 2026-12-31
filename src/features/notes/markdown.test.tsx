import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeMarkdown } from './markdown';

afterEach(cleanup);

describe('SafeMarkdown', () => {
  it('HTML と script を要素として解釈しない', () => {
    const { container } = render(
      <SafeMarkdown source={'<script>alert(1)</script>\n<img src=x onerror=alert(1)> **太字**'} />,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(screen.getByText('太字')).toHaveProperty('tagName', 'STRONG');
  });

  it('https のリンクだけを安全な属性で描画する', () => {
    const { container } = render(
      <SafeMarkdown
        source={
          '[公式](https://docs.aws.amazon.com/) [危険](javascript:alert(1)) [平文](http://example.com/)'
        }
      />,
    );
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://docs.aws.amazon.com/');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    expect(container.textContent).toContain('危険');
    expect(container.textContent).toContain('平文');
  });

  it('見出し・リスト・引用・コード・インライン記法を React 要素で描画する', () => {
    const { container } = render(
      <SafeMarkdown
        source={[
          '# 見出し',
          '',
          '- 項目1',
          '- 項目2',
          '',
          '1. 手順1',
          '2. 手順2',
          '',
          '> 引用文',
          '',
          '```',
          'const x = 1;',
          '```',
          '',
          '`code` と **強調** を含む段落',
        ].join('\n')}
      />,
    );
    expect(container.querySelector('h2')?.textContent).toBe('見出し');
    expect(container.querySelectorAll('ul li')).toHaveLength(2);
    expect(container.querySelectorAll('ol li')).toHaveLength(2);
    expect(container.querySelector('blockquote')?.textContent).toContain('引用文');
    expect(container.querySelector('pre code')?.textContent).toBe('const x = 1;');
    expect(container.querySelector('code')?.textContent).toBeTruthy();
    expect(container.querySelector('strong')?.textContent).toBe('強調');
  });
});

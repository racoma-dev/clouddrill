import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Button, IconButton } from './button';
import { Checkbox } from './choice';
import { Dialog, DialogContent, DialogTrigger } from './dialog';
import { Field } from './field';
import { Input } from './input';
import { Progress } from './progress';

afterEach(cleanup);

describe('共通UI', () => {
  it('読み込み中のボタンは押せない', () => {
    render(<Button loading>保存</Button>);
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
  });

  it('アイコンボタンは読み上げ名を持つ', () => {
    render(<IconButton label="検索" />);
    expect(screen.getByRole('button', { name: '検索' })).toHaveAttribute('type', 'button');
  });

  it('入力欄にラベルとエラー文が結び付く', () => {
    render(
      <Field label="問題数" error="必須です">
        {(control) => <Input {...control} />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: '問題数' });
    expect(input).toHaveAccessibleDescription('必須です');
    expect(input).toBeInvalid();
  });

  it('チェックボックスは行の文字を押しても切り替わる', async () => {
    const user = userEvent.setup();
    render(<Checkbox label="苦手だけ" />);
    await user.click(screen.getByText('苦手だけ'));
    expect(screen.getByRole('checkbox', { name: '苦手だけ' })).toBeChecked();
  });

  it('進捗は範囲内に丸める', () => {
    render(<Progress label="進捗" value={150} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('ダイアログはEscで閉じて、開いたボタンにフォーカスが戻る', async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>開く</DialogTrigger>
        <DialogContent title="確認" />
      </Dialog>,
    );
    const trigger = screen.getByRole('button', { name: '開く' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: '確認' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MessageReactions } from '../components/MessageActions';
import type { Thread } from '../components/useMessenger';
import { CreateExpenseModal } from '../components/CreateExpenseModal';
import { formatThreadPreview } from '../services/locationSharesApi';

afterEach(cleanup);
it.each(['-100', '1e3'])('keeps and explains invalid amount %s without a split preview', value => {
  const submit = vi.fn();
  render(<CreateExpenseModal currentUserName="Host" memberCount={2} onClose={vi.fn()} onSubmit={submit} />);
  fireEvent.change(screen.getByLabelText('Tổng số tiền (VND)'), { target: { value } });
  expect((screen.getByLabelText('Tổng số tiền (VND)') as HTMLInputElement).value).toBe(value);
  expect(screen.getByRole('alert').textContent).toContain('VND nguyên dương');
  expect(screen.queryByText(/Chia đều/)).toBeNull();
});
it.each(['tripmate:reply:44\nQA03 - Trả lời', 'Bạn: tripmate:reply:44\nQA03 - Trả lời'])('formats a reply preview without its storage marker', value => {
  expect(formatThreadPreview(value)).toBe(value.startsWith('Bạn: ') ? 'Bạn: QA03 - Trả lời' : 'QA03 - Trả lời');
});

it('places the reaction picker below an anchor at the top of the message stream', () => {
  const thread: Thread = { key: 'direct:12', id: 12, kind: 'direct', title: 'Chat', preview: null, updatedAt: null, unread: 0 };
  render(<div role="log"><MessageReactions thread={thread} id={1} side="left" disabled={false} initialReactions={{ counts: {}, mine: null }} /></div>);
  const trigger = screen.getByRole('button', { name: 'Thả cảm xúc' });
  vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue({ top: 120, bottom: 152, left: 390, right: 422, width: 32, height: 32, x: 390, y: 120, toJSON() { return {}; } });
  vi.spyOn(screen.getByRole('log'), 'getBoundingClientRect').mockReturnValue({ top: 110, bottom: 450, left: 0, right: 650, width: 650, height: 340, x: 0, y: 110, toJSON() { return {}; } });
  fireEvent.click(trigger);
  const picker = screen.getByRole('button', { name: 'Thả cảm xúc 🎉' }).parentElement!;
  expect(picker.style.top).toBe('156px');
  expect(screen.getByRole('log').contains(picker)).toBe(false);
  fireEvent.keyDown(picker, { key: 'Escape' });
  expect(screen.queryByRole('button', { name: 'Thả cảm xúc 🎉' })).toBeNull();
});

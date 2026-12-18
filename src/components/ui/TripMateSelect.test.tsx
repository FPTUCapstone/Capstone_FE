import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TripMateSelect } from './TripMateSelect';

const OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: '5', label: '5 km' },
  { value: '10', label: '10 km' },
] as const;

describe('TripMateSelect', () => {
  afterEach(cleanup);

  it('opens listbox on click, selects an option, and renders zero material icons', () => {
    const onChange = vi.fn();
    const { container } = render(
      <TripMateSelect
        ariaLabel="Bán kính tìm kiếm"
        prefixLabel="Bán kính"
        options={OPTIONS}
        value="all"
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Bán kính tìm kiếm' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelectorAll('.material-symbols-outlined')).toHaveLength(0);

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('option', { name: 'Tất cả' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('option', { name: '10 km' }));
    expect(onChange).toHaveBeenCalledWith('10');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('supports keyboard navigation (ArrowDown, Enter, Escape) and outside click close', () => {
    const onChange = vi.fn();
    render(
      <div>
        <TripMateSelect
          ariaLabel="Sắp xếp"
          options={OPTIONS}
          value="all"
          onChange={onChange}
        />
        <button type="button">Outside</button>
      </div>,
    );

    const trigger = screen.getByRole('combobox', { name: 'Sắp xếp' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('5');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});

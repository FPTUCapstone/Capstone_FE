import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LatePlanConfirmDialog } from '../components/LatePlanConfirmDialog';

function renderDialog(dropOptions: Array<{ ids: number[]; names: string[] }>, onDrop = vi.fn()) {
  render(
    <LatePlanConfirmDialog
      plan={{ lateMinutes: 216, dropOptions: dropOptions.map((option) => option.ids) }}
      endTime="17:00"
      dropOptions={dropOptions}
      transportMode="Car"
      onCreateAnyway={vi.fn()}
      onDrop={onDrop}
      onSwitchToMotorbike={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return onDrop;
}

describe('LatePlanConfirmDialog drop options (QA-05b)', () => {
  afterEach(cleanup);

  it('offers every drop option the server gave and drops exactly the one clicked', () => {
    const onDrop = renderDialog([
      { ids: [7], names: ['Khu du lịch Bà Nà'] },
      { ids: [4882], names: ['VinWonders Nam Hội An'] },
    ]);

    expect(screen.getByRole('button', { name: /Bỏ bớt Khu du lịch Bà Nà & tạo lịch/ })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Bỏ bớt VinWonders Nam Hội An & tạo lịch/ }));

    expect(onDrop).toHaveBeenCalledTimes(1);
    expect([...onDrop.mock.calls[0][0]]).toEqual([4882]);
  });

  it('hides the offer when no option names a place the traveler chose', () => {
    renderDialog([]);

    expect(screen.queryByRole('button', { name: /Bỏ bớt/ })).toBeNull();
  });
});

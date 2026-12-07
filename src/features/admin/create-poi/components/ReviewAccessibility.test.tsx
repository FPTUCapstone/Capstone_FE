import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createEmptyPoiForm } from '../services/poi-contract';
import { LocationSection } from './LocationSection';
import { OpeningHoursSection } from './OpeningHoursSection';
import { VisitAttributesSection } from './VisitAttributesSection';

describe('Create POI reviewed controls', () => {
  it('names the shelter checkbox and lets its visible text toggle the value', () => {
    const onChange = vi.fn();
    render(<VisitAttributesSection formData={createEmptyPoiForm()} errors={{}} onChange={onChange} />);

    const checkbox = screen.getByRole('checkbox', { name: 'Có mái che tại địa điểm' });
    fireEvent.click(screen.getByText('Có mái che tại địa điểm'));
    expect(checkbox).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith('has_shelter', true);
  });

  it('connects a day-level schedule error to both time inputs', () => {
    const formData = createEmptyPoiForm();
    formData.operating_schedule = [{ day_name: 'Monday', day_of_week: 1, is_open: true, open_time: '18:00', close_time: '09:00' }];
    const message = 'Thứ Hai: giờ mở cửa phải sớm hơn giờ đóng cửa trong cùng ngày.';
    render(<OpeningHoursSection formData={formData} errors={{ 'operating_schedule.1': message }} onChange={vi.fn()} />);

    const opening = screen.getByLabelText('Thứ Hai giờ mở cửa');
    const closing = screen.getByLabelText('Thứ Hai giờ đóng cửa');
    const errorId = opening.getAttribute('aria-describedby');
    expect(errorId).toBeTruthy();
    expect(closing.getAttribute('aria-describedby')).toBe(errorId);
    expect(document.getElementById(errorId ?? '')?.textContent).toBe(message);
  });

  it('renders LocationSection with coordinate inputs and no illustrative-preview placeholder', () => {
    const onChange = vi.fn();
    render(<LocationSection formData={createEmptyPoiForm()} errors={{}} onChange={onChange} />);

    expect(screen.queryByText(/illustrative preview/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Vĩ độ/i), { target: { value: '16.061099' } });
    expect(onChange).toHaveBeenCalledWith('latitude', '16.061099');
  });
});

import { describe, expect, it } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from '../fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail } from '../types/update-poi';
import { detailToForm, mapUpdatePoiErrors, toUpdatePoiRequest, validateUpdateForm } from './update-poi-contract';

const detail = JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail;
const none = { confirmDuplicate: false, referenceSnapshotToken: null };

describe('update-poi contract', () => {
  it('prefills the form from the GET detail, keeping days by number and names for display', () => {
    const form = detailToForm(detail);
    expect(form).toMatchObject({
      name: 'My Khe Beach', category_id: '3', description: 'A long beach.', address: 'Vo Nguyen Giap, Da Nang',
      latitude: 16.061234, longitude: 108.247654, environment_setting: 'Outdoor',
      avg_visit_duration_minutes: 90, has_shelter: false, tags: [1, 4],
    });
    expect(form.operating_schedule).toEqual([
      { day_of_week: 0, day_name: 'Chủ nhật', is_open: true, open_time: '08:00', close_time: '18:00' },
      { day_of_week: 1, day_name: 'Thứ hai', is_open: false, open_time: '', close_time: '' },
    ]);
  });

  it('sends the unchanged form back as a full PUT body with updatedAtUtc echoed verbatim (7 digits)', () => {
    const request = toUpdatePoiRequest(detailToForm(detail), detail.updatedAtUtc, none);
    expect(request.expectedUpdatedAtUtc).toBe(UPDATED_AT_VERBATIM);
    expect(request.expectedUpdatedAtUtc).toMatch(/\.\d{7}\+00:00$/);
    expect(request).toEqual({
      name: 'My Khe Beach', categoryId: 3, latitude: 16.061234, longitude: 108.247654,
      address: 'Vo Nguyen Giap, Da Nang', description: 'A long beach.',
      indoorOutdoor: 'Outdoor', averageVisitDurationMinutes: 90, hasShelter: false,
      openingHours: [
        { dayOfWeek: 0, openTime: '08:00:00', closeTime: '18:00:00', isClosed: false },
        { dayOfWeek: 1, openTime: null, closeTime: null, isClosed: true },
      ],
      tagIds: [1, 4], expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, confirmDuplicate: false, referenceSnapshotToken: null,
      openingHoursStatus: 'Verified',
      openingBreaks: [],
    });
    expect(request).not.toHaveProperty('id');
    expect(request).not.toHaveProperty('status');
  });

  it('round-trips the opening hours status and treats an older backend without it as Verified', () => {
    const estimated = detailToForm({ ...detail, openingHoursStatus: 'Estimated' });
    expect(estimated.opening_hours_status).toBe('Estimated');
    expect(toUpdatePoiRequest(estimated, detail.updatedAtUtc, none).openingHoursStatus).toBe('Estimated');
    const legacy: AdminPoiDetail = { ...detail };
    delete legacy.openingHoursStatus;
    expect(detailToForm(legacy).opening_hours_status).toBe('Verified');
  });

  it('prefills and sends back the lunch break of a day (UC-52 batch D)', () => {
    const withBreak = detailToForm({
      ...detail,
      openingBreaks: [{ dayOfWeek: 0, breakStart: '11:30:00', breakEnd: '13:30:00' }],
    });
    expect(withBreak.operating_schedule[0]).toMatchObject({ break_start: '11:30', break_end: '13:30' });
    expect(toUpdatePoiRequest(withBreak, detail.updatedAtUtc, none).openingBreaks).toEqual([
      { dayOfWeek: 0, breakStart: '11:30:00', breakEnd: '13:30:00' },
    ]);
  });

  it('keeps non-zero seconds in times instead of silently truncating them', () => {
    const form = detailToForm({ ...detail, openingHours: [{ dayOfWeek: 2, openTime: '08:00:30', closeTime: '18:00:00', isClosed: false }] });
    expect(toUpdatePoiRequest(form, detail.updatedAtUtc, none).openingHours[0].openTime).toBe('08:00:30');
  });

  it('turns blank address/description into null and sends empty lists as [] (never null)', () => {
    const form = { ...detailToForm(detail), address: '  ', description: '', tags: [], operating_schedule: [] };
    const request = toUpdatePoiRequest(form, detail.updatedAtUtc, none);
    expect(request).toMatchObject({ address: null, description: null, tagIds: [], openingHours: [] });
  });

  it('carries both accumulated confirmations on every resubmit', () => {
    const request = toUpdatePoiRequest(detailToForm(detail), detail.updatedAtUtc, { confirmDuplicate: true, referenceSnapshotToken: 'TOKEN' });
    expect(request).toMatchObject({ confirmDuplicate: true, referenceSnapshotToken: 'TOKEN' });
  });

  it('requires the visit duration (PUT is a full replace) unlike Create', () => {
    const form = { ...detailToForm(detail), avg_visit_duration_minutes: '' };
    expect(validateUpdateForm(form).avg_visit_duration_minutes).toBeTruthy();
    expect(() => toUpdatePoiRequest(form, detail.updatedAtUtc, none)).toThrow();
  });

  it('refuses to build a body from an invalid form', () => {
    expect(() => toUpdatePoiRequest({ ...detailToForm(detail), latitude: 91 }, detail.updatedAtUtc, none)).toThrow('Invalid POI form');
  });

  it('maps 400 validation error keys case-insensitively including nested OpeningHours and TagIds', () => {
    const form = detailToForm(detail);
    const mapped = mapUpdatePoiErrors(
      {
        '$.Name': ['Name is required.'],
        CategoryId: ['Category invalid.'],
        LATITUDE: ['Out of range.'],
        'OpeningHours[0].DayOfWeek': ['Invalid day.'],
        'OpeningHours[1]': ['Closed day cannot have hours.'],
        'TagIds[0]': ['Invalid tag.'],
        AverageVisitDurationMinutes: ['Must be positive.'],
      },
      form,
    );
    expect(mapped).toEqual({
      name: 'Tên địa điểm là thông tin bắt buộc.',
      category_id: 'Danh mục không hợp lệ. Vui lòng kiểm tra lại.',
      latitude: 'Vĩ độ phải từ -90 đến 90.',
      'operating_schedule.0': 'Ngày trong tuần không hợp lệ.',
      'operating_schedule.1': 'Ngày đóng cửa không được có giờ mở hoặc giờ đóng cửa.',
      tags: 'Thẻ không hợp lệ. Vui lòng kiểm tra lại.',
      avg_visit_duration_minutes: 'Thời gian tham quan phải lớn hơn 0.',
    });
  });
});

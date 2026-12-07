import { existsSync } from 'node:fs';
import path from 'node:path';

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AdminDashboard } from './AdminDashboard';
import { adminDashboardEn } from './resources/en';


function collectResourceStrings(value: unknown, into: Set<string>): Set<string> {
  if (typeof value === 'string') into.add(value);
  else if (Array.isArray(value)) value.forEach((item) => collectResourceStrings(item, into));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => collectResourceStrings(item, into));
  return into;
}

function visibleTextNodes(root: HTMLElement): string[] {
  const texts: string[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement?.closest('[aria-hidden="true"]')) continue;
    const text = node.textContent?.trim();
    if (text) texts.push(text);
  }
  return texts;
}

function routeFileExists(href: string): boolean {
  const relative = href.replace(/^\/admin/, '');
  const candidates = [
    path.join(process.cwd(), 'app', 'admin', '(console)', relative, 'page.tsx'),
    path.join(process.cwd(), 'app', href, 'page.tsx'),
  ];
  return candidates.some((candidate) => existsSync(candidate));
}

describe('AdminDashboard (Screen #5)', () => {
  it('renders counts and distinguishes zero from a failed request', () => {
    const { rerender } = render(<AdminDashboard summary={{
      travelers: 1240, newTravelers: 20, publicTours: 7, totalTours: 9,
      activeOperators: 2, pendingOperators: 1, confirmedBookings: 0,
      windowStartUtc: '2026-11-07T12:00:00Z', asOfUtc: '2026-12-07T12:00:00Z',
    }} />);
    const summary = screen.getByRole('region', { name: 'Tổng quan nền tảng' });
    expect(within(summary).getByText('1.240')).toBeTruthy();
    expect(within(summary).getByText('0')).toBeTruthy();

    rerender(<AdminDashboard summary={null} />);
    expect(screen.getByText('Không tải được số liệu tổng quan.')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('renders no synthetic KPI, percentage, city, map or queue figures', () => {
    const { container } = render(<AdminDashboard />);
    const text = container.textContent ?? '';

    expect(text).not.toMatch(/\d/);
    for (const removed of ['2,450', '142', '412', '98.4%', 'Super Admin', 'Hà Nội', 'Đà Nẵng', 'TP.HCM']) {
      expect(text).not.toContain(removed);
    }
    expect(container.querySelector('[style*="background-image"]')).toBeNull();
  });

  it('renders Vietnamese copy that comes from the resource file only', () => {
    const { container } = render(<AdminDashboard />);
    const resourceStrings = collectResourceStrings(adminDashboardEn, new Set());

    for (const text of visibleTextNodes(container)) {
      expect(resourceStrings.has(text), `"${text}" is not resource-backed`).toBe(true);
    }
    expect(container.textContent).not.toMatch(/\b(MSG|BR)-?\d+/);
  });

  it('links only to modules whose route exists on this branch', () => {
    render(<AdminDashboard />);
    const links = screen.getAllByRole('link');

    expect(links.map((link) => link.getAttribute('href')).sort()).toEqual(
      ['/admin/audit-logs', '/admin/users', '/admin/reports', '/admin/catalogue/points-of-interest'].sort(),
    );
    for (const link of links) {
      expect(routeFileExists(link.getAttribute('href') ?? '')).toBe(true);
    }
  });

  it('makes the existing Admin modules available without obsolete placeholders', () => {
    render(<AdminDashboard />);

    const expectations: Record<string, string> = {
      'Báo cáo thống kê': adminDashboardEn.statusLabels.available,
      'Quản lý người dùng': adminDashboardEn.statusLabels.available,
      'Danh mục điểm tham quan': adminDashboardEn.statusLabels.available,
      'Nhật ký hệ thống': adminDashboardEn.statusLabels.available,
    };

    for (const [title, status] of Object.entries(expectations)) {
      const card = screen.getByRole('article', { name: title });
      expect(within(card).getByText(status)).toBeTruthy();
      if (status !== adminDashboardEn.statusLabels.available) {
        expect(within(card).queryByRole('link')).toBeNull();
      }
    }
  });

  it('does not surface removed configuration or Staff workspace entries', () => {
    render(<AdminDashboard />);
    expect(screen.queryByRole('article', { name: 'System Configuration' })).toBeNull();
    expect(screen.queryByRole('article', { name: 'Commission Reconciliation' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Staff Workspace/i })).toBeNull();
  });
});

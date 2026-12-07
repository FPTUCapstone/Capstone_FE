import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingHero } from '../components/LandingHero';
import { CentralVietnamShowcase } from '../components/CentralVietnamShowcase';
import { ROUTES } from '@/lib/routes';

// Mock IntersectionObserver
beforeEach(() => {
  class MockIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = '';
    readonly thresholds: ReadonlyArray<number> = [];
    constructor(private callback: IntersectionObserverCallback) {}
    observe(target: Element) {
      this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this);
    }
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }
  window.IntersectionObserver = MockIntersectionObserver;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Landing content for travelers', () => {
  it('shows the regional guide, working travel links and an Android entry point', () => {
    render(<LandingHero />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Một ngày ở miền Trung');
    expect(screen.getByRole('link', { name: 'Lập lịch trình' }).getAttribute('href')).toBe(ROUTES.plan);
    expect(screen.getByRole('link', { name: 'Khám phá tour' }).getAttribute('href')).toBe(ROUTES.tours);
    expect(screen.getByRole('link', { name: 'Ứng dụng Android' }).getAttribute('href')).toBe('#android-download');
  });

  it('uses published hero content without playing the unrelated Sơn Trà video', () => {
    render(<LandingHero hero={{
      headline: 'Một ngày bên sông Hoài', subHeadline: 'Tản bộ qua phố cổ',
      backgroundImage: { mediaId: 'photo', url: 'https://example.org/hoi-an.jpg' },
      ctaLabel: 'Xem phố cổ', ctaTarget: '/pois?search=Hội%20An',
    }} />);
    expect(screen.getByRole('heading', { name: 'Một ngày bên sông Hoài' })).toBeDefined();
    expect(screen.getByText('Tản bộ qua phố cổ')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Xem phố cổ' }).getAttribute('href')).toBe('/pois?search=Hội%20An');
    expect(screen.getByTestId('hero-poster').getAttribute('src')).toBe('https://example.org/hoi-an.jpg');
    expect(screen.queryByTestId('hero-video')).toBeNull();
  });

  it('falls back to a local travel action when a published target is malformed', () => {
    render(<LandingHero hero={{
      headline: 'Hội An', subHeadline: '', backgroundImage: null,
      ctaLabel: 'Xem', ctaTarget: 'javascript:void(0)',
    }} />);
    expect(screen.getByRole('link', { name: 'Lập lịch trình' }).getAttribute('href')).toBe(ROUTES.plan);
  });

  it('shows curated points of interest without illustrative counts or simulated weather', () => {
    render(<CentralVietnamShowcase />);
    expect(screen.getByRole('heading', { name: 'Chọn điểm dừng chân' })).toBeDefined();
    expect(screen.getByText('Cầu Rồng')).toBeDefined();
    expect(screen.getByText('Bãi biển Mỹ Khê')).toBeDefined();
    expect(screen.queryByText(/°C/)).toBeNull();
    expect(screen.queryByText('48')).toBeNull();
  });

  it('can browse CMS destinations without static city names or hardcoded city IDs', () => {
    render(<CentralVietnamShowcase destinations={[
      { id: '1', name: 'Thanh Hà', image: null, description: 'Tham quan làng gốm.' },
      { id: '2', name: 'Kim Bồng', image: null, description: 'Ghé xưởng mộc.' },
    ]} />);
    expect(screen.getByText('Tham quan làng gốm.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Chọn điểm đến Kim Bồng' }));
    expect(screen.getByText('Ghé xưởng mộc.')).toBeDefined();
    expect(screen.queryByText('Đà Nẵng')).toBeNull();
  });

  it('uses the catalog link when the published selection is empty', () => {
    render(<CentralVietnamShowcase destinations={[]} />);
    expect(screen.getByRole('link', { name: 'Khám phá địa điểm' }).getAttribute('href')).toBe(ROUTES.pois);
    expect(screen.queryByRole('button', { name: /Chọn điểm đến/ })).toBeNull();
  });
});

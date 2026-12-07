import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FinalCtaSection } from '../components/FinalCtaSection';

afterEach(cleanup);

describe('public Android download', () => {
  it('offers a direct APK download without signing in', () => {
    render(<FinalCtaSection androidDownloadUrl="/downloads/tripmate-demo.apk" />);
    const link = screen.getByRole('link', { name: 'Tải APK cho Android' });
    expect(link.getAttribute('href')).toBe('/downloads/tripmate-demo.apk');
    expect(link.hasAttribute('download')).toBe(true);
    expect(screen.getByText('Bản demo Android')).toBeDefined();
  });

  it('explains when the build is unavailable and keeps web navigation usable', () => {
    render(<FinalCtaSection androidDownloadUrl={null} />);
    expect(screen.queryByRole('link', { name: 'Tải APK cho Android' })).toBeNull();
    expect(screen.getByText(/chưa có bản tải/i)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Khám phá tour bản địa' }).getAttribute('href')).toBe('/tours');
  });
});

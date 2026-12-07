import { LandingPage } from '@/features/public/landing/LandingPage';
import { getAndroidDownloadUrl } from '@/features/public/landing/androidDownload.server';
import { getPublishedLandingContent } from '@/features/public/landing/publishedLanding.server';

export default async function HomePage() {
  const [content, androidDownloadUrl] = await Promise.all([
    getPublishedLandingContent(),
    getAndroidDownloadUrl(),
  ]);
  return <LandingPage content={content} androidDownloadUrl={androidDownloadUrl} />;
}

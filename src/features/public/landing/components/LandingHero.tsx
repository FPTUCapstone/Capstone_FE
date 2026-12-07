/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useLayoutEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import Link from 'next/link';
import type { HeroContent } from '@/features/admin/landing-content/landingContent';
import { safeLandingUrl } from '../landingUrl';
import { ROUTES } from '@/lib/routes';
import {
  canAccessTravelerActions,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { useAuthContext } from '@/features/auth/session/useAuthContext';
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(SplitText);
}

/**
 * Hook to execute layout effects on client while avoiding SSR warnings.
 */
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface LandingHeroProps {
  hero?: HeroContent;
  activeCity?: 'danang' | 'hoian' | 'hue';
  onSelectCity?: (city: 'danang' | 'hoian' | 'hue') => void;
}

/**
 * Detects system reduced-motion preference via matchMedia.
 */
function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Detects network Save-Data constraint via NetworkInformation API.
 */
function getSystemSaveData(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = navigator as any;
    return nav.connection?.saveData === true;
  } catch {
    return false;
  }
}

/**
 * Subscribes to changes in prefers-reduced-motion media query.
 */
function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  try {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', callback);
      return () => mediaQuery.removeEventListener('change', callback);
    } else if (typeof (mediaQuery as unknown as { addListener: (cb: () => void) => void }).addListener === 'function') {
      (mediaQuery as unknown as { addListener: (cb: () => void) => void }).addListener(callback);
      return () => (mediaQuery as unknown as { removeListener: (cb: () => void) => void }).removeListener(callback);
    }
  } catch {
    // Graceful fallback
  }
  return () => {};
}

/**
 * Returns client snapshot of prefers-reduced-motion state.
 */
function getReducedMotionSnapshot(): boolean {
  return getSystemReducedMotion();
}

/**
 * Returns SSR snapshot of prefers-reduced-motion state.
 */
function getReducedMotionServerSnapshot(): boolean {
  return false;
}

/**
 * Subscribes to resize and media query changes for video eligibility.
 */
function subscribeVideoEligibility(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const cleanups: (() => void)[] = [];
  try {
    if (window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', callback);
        cleanups.push(() => mediaQuery.removeEventListener('change', callback));
      } else if (typeof (mediaQuery as unknown as { addListener: (cb: () => void) => void }).addListener === 'function') {
        (mediaQuery as unknown as { addListener: (cb: () => void) => void }).addListener(callback);
        cleanups.push(() => (mediaQuery as unknown as { removeListener: (cb: () => void) => void }).removeListener(callback));
      }
    }
  } catch {
    // Ignore matchMedia errors
  }

  window.addEventListener('resize', callback);
  cleanups.push(() => window.removeEventListener('resize', callback));

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

/**
 * Returns client snapshot determining video eligibility.
 */
function getVideoEligibilitySnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const reduced = getSystemReducedMotion();
  const saveData = getSystemSaveData();
  const isDesktopOrTablet = window.innerWidth >= 768;
  return !reduced && !saveData && isDesktopOrTablet;
}

/**
 * Returns SSR snapshot determining video eligibility.
 */
function getVideoEligibilityServerSnapshot(): boolean {
  return false;
}

/**
 * Modern Explorer Da Nang Homepage Hero — Cinematic Da Nang Travel Enhancement.
 *
 * Coordinated Enhancements:
 * A. Cinematic Masked Line Reveal for Headline via GSAP SplitText
 * B. Son Tra Cinematic Aerial Drone Video Background with instant-loading image poster fallback
 */
export function LandingHero({ hero }: LandingHeroProps) {
  const publishedImage = safeLandingUrl(hero?.backgroundImage?.url);
  const publishedTarget = safeLandingUrl(hero?.ctaTarget);
  const title = hero?.headline.trim() || 'Một ngày ở miền Trung.';
  const description = hero ? hero.subHeadline.trim() : 'Dạo qua chợ Cồn, ghé làng mộc Kim Bồng hay đón gió ở Mỹ Khê. Chọn điểm bạn thích và xếp thành lịch trình một ngày.';
  const authContext = useAuthContext();
  const showPlanCta = canAccessTravelerActions(
    authContext ? 'authenticated' : 'unauthenticated',
    authContext,
  );
  const workspaceAction = authContext ? getWorkspaceActionMeta(authContext) : null;
  const sectionRef = useRef<HTMLElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const ctaContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const deviceAllowsVideo = useSyncExternalStore(
    subscribeVideoEligibility,
    getVideoEligibilitySnapshot,
    getVideoEligibilityServerSnapshot
  );

  const isVideoEligible = deviceAllowsVideo && !publishedImage;

  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [isVideoReady, setIsVideoReady] = useState(false);
  const userPausedRef = useRef(false);

  // 1. Playback Lifecycle: Handle Autoplay, Viewport Intersections & Document Visibility
  useEffect(() => {
    if (!isVideoEligible) return;

    const videoEl = videoRef.current;
    const sectionEl = sectionRef.current;
    if (!videoEl || !sectionEl) return;

    // Safe playback helpers
    const safePlay = () => {
      try {
        if (typeof videoEl.play === 'function') {
          const promise = videoEl.play();
          if (promise && typeof promise.then === 'function') {
            promise
              .then(() => setIsVideoPlaying(true))
              .catch(() => {
                // Graceful autoplay policy fallback; retains poster silently
                setIsVideoPlaying(false);
              });
          } else {
            setIsVideoPlaying(true);
          }
        }
      } catch {
        setIsVideoPlaying(false);
      }
    };

    const safePause = () => {
      try {
        if (typeof videoEl.pause === 'function') {
          videoEl.pause();
        }
      } catch {}
      setIsVideoPlaying(false);
    };

    // Safely check IntersectionObserver availability
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;

          if (entry.isIntersecting && entry.intersectionRatio >= 0.15) {
            if (!userPausedRef.current && document.visibilityState === 'visible') {
              safePlay();
            }
          } else {
            safePause();
          }
        },
        { threshold: [0, 0.15, 0.5] }
      );

      observer.observe(sectionEl);
    }

    // Document visibility change handler
    const handleVisibilityChange = () => {
      if (document.hidden) {
        safePause();
      } else {
        if (!userPausedRef.current) {
          safePlay();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (observer) {
        observer.disconnect();
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      setIsVideoPlaying(false);
      setIsVideoReady(false);
    };
  }, [isVideoEligible]);

  // Accessible User Playback Toggle
  const togglePlayback = useCallback(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    if (isVideoPlaying) {
      try {
        videoEl.pause();
      } catch {}
      userPausedRef.current = true;
      setIsVideoPlaying(false);
    } else {
      userPausedRef.current = false;
      try {
        const promise = videoEl.play();
        if (promise && typeof promise.then === 'function') {
          promise
            .then(() => setIsVideoPlaying(true))
            .catch(() => {});
        } else {
          setIsVideoPlaying(true);
        }
      } catch {}
    }
  }, [isVideoPlaying]);

  // 3. Cinematic Editorial Masked Line Reveal & Entrance Choreography
  useIsomorphicLayoutEffect(() => {
    if (isReducedMotion) return;

    const headlineEl = headlineRef.current;
    const eyebrowEl = eyebrowRef.current;
    const descEl = descRef.current;
    const ctaEl = ctaContainerRef.current;
    const containerEl = sectionRef.current;

    if (!headlineEl || !containerEl) return;

    let hasEntranceFinished = false;

    // Use gsap.context for scoped, leak-free animation cleanup
    const ctx = gsap.context(() => {
      try {
        new SplitText(headlineEl, {
          type: 'lines',
          mask: 'lines',
          linesClass: 'editorial-split-line',
          autoSplit: true,
          onSplit: (instance) => {
            if (!hasEntranceFinished) {
              // During initial entrance, return timeline animation with 0.35s delay
              return gsap.from(instance.lines, {
                y: 24,
                opacity: 0,
                duration: 0.75,
                stagger: 0.13,
                ease: 'power3.out',
                delay: 0.35,
              });
            } else {
              // After initial entrance, keep lines rendered in their settled state upon reflow
              gsap.set(instance.lines, { y: 0, opacity: 1 });
            }
          },
        });

        const tl = gsap.timeline({
          onComplete: () => {
            hasEntranceFinished = true;
          },
        });

        // Stage 1: Eyebrow subtle upward entrance (0.05 - 0.55s)
        if (eyebrowEl) {
          tl.fromTo(
            eyebrowEl,
            { y: 12, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' },
            0.05
          );
        }

        // Stage 3: Supporting description soft fade-in (0.95 - 1.45s)
        if (descEl) {
          tl.fromTo(
            descEl,
            { y: 14, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.5, ease: 'power2.out' },
            0.95
          );
        }

        // Stage 4: CTA buttons coordinated reveal (1.1 - 1.6s)
        if (ctaEl && ctaEl.children.length > 0) {
          tl.fromTo(
            ctaEl.children,
            { y: 12, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.45, stagger: 0.1, ease: 'power2.out' },
            1.1
          );
        }

      } catch {
        // Fallback: If SplitText or GSAP encounter an issue, guarantee full visibility
        gsap.set([headlineEl, eyebrowEl, descEl, ctaEl], { opacity: 1, y: 0 });
      }
    }, containerEl);

    return () => {
      ctx.revert();
    };
  }, [isReducedMotion, title]);

  return (
    <section
      ref={sectionRef}
      aria-labelledby="landing-hero-title"
      className="relative isolate flex min-h-[540px] w-full items-end overflow-hidden bg-brand-navy text-white sm:min-h-[590px] lg:min-h-[min(680px,82svh)]"
    >
      {/* Layer 0 (z-0): Full-Bleed Edge-to-Edge Static Da Nang Poster (Instant LCP & Fallback) */}
      <div className="absolute inset-0 z-0">
        <img
          data-testid="hero-poster"
          src={publishedImage ?? '/images/landing/hero-danang-sontra.jpg'}
          alt={publishedImage ? '' : 'Toàn cảnh bán đảo Sơn Trà và vịnh biển Đà Nẵng dưới ánh nắng sớm'}
          className="h-full w-full object-cover object-[58%_center] sm:object-center transition-transform duration-1000 ease-out will-change-transform"
          loading="eager"
          fetchPriority="high"
        />
      </div>

      {/* Layer 1 (z-5): Cinematic Son Tra Background Video (Lazy mounted & progressive transition) */}
      {isVideoEligible && (
        <div className="absolute inset-0 z-5 overflow-hidden pointer-events-none" aria-hidden="true">
          <video
            ref={videoRef}
            data-testid="hero-video"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onCanPlay={() => setIsVideoReady(true)}
            onPlaying={() => {
              setIsVideoReady(true);
              setIsVideoPlaying(true);
            }}
            className={`h-full w-full object-cover object-[58%_center] sm:object-center transition-opacity duration-700 ease-out ${
              isVideoReady && isVideoPlaying ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <source src="/videos/landing/hero-danang-sontra.webm" type="video/webm" />
            <source src="/videos/landing/hero-danang-sontra.mp4" type="video/mp4" />
          </video>
        </div>
      )}

      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-linear-to-t from-brand-navyContainer/95 via-black/30 to-transparent sm:bg-linear-to-r sm:from-brand-navyContainer/90 sm:via-brand-navyContainer/50 sm:via-45% sm:to-transparent" />
      <div className="relative z-20 mx-auto w-full max-w-[1500px] px-6 pb-12 pt-28 sm:px-12 sm:py-20 lg:px-20 lg:py-24">
        <div className="max-w-2xl">
          <div ref={eyebrowRef} className="mb-5 flex items-center gap-3 text-sm font-semibold text-white">
            <span aria-hidden="true" className="h-px w-8 bg-white/75" /> Cẩm nang TripMate
          </div>
          <h1 id="landing-hero-title" ref={headlineRef} className="max-w-[14ch] break-words font-[family-name:var(--font-bricolage)] text-[clamp(3.25rem,6.7vw,6.4rem)] font-extrabold leading-[1.08] tracking-[-0.05em] text-balance">
            {title}
          </h1>
          {description && (
            <p ref={descRef} className="mt-5 max-w-[48ch] break-words font-[family-name:var(--font-manrope)] text-base leading-relaxed text-white sm:text-lg">
              {description}
            </p>
          )}
          <div ref={ctaContainerRef} className="mt-8 flex flex-wrap items-center gap-3">
            {showPlanCta ? (
              <Link href={publishedTarget ?? ROUTES.plan} className="inline-flex min-h-12 items-center gap-3 rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-navy hover:bg-soft-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                {publishedTarget && hero?.ctaLabel.trim() ? hero.ctaLabel : 'Lập lịch trình'}
                <span aria-hidden="true">↗</span>
              </Link>
            ) : workspaceAction ? (
              <Link href={workspaceAction.href} className="inline-flex min-h-12 items-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-navy hover:bg-soft-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                {workspaceAction.label}
              </Link>
            ) : null}
            {(!showPlanCta || publishedTarget !== ROUTES.tours) && (
              <Link href={ROUTES.tours} className="inline-flex min-h-12 items-center rounded-xl border border-white/65 bg-black/20 px-5 py-3 text-sm font-bold text-white hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
                Khám phá tour
              </Link>
            )}
            <a href="#android-download" className="inline-flex min-h-12 items-center px-1.5 text-sm font-semibold text-white underline decoration-white/65 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
              Ứng dụng Android
            </a>
          </div>
        </div>
      </div>
      {!publishedImage && (
        <div className="absolute right-6 top-5 z-20 flex items-center gap-2 rounded-full bg-brand-navyContainer/70 px-3 text-xs font-semibold text-white sm:top-auto sm:bottom-6 sm:right-8">
          <span className="py-2">Bán đảo Sơn Trà, Đà Nẵng</span>
          {isVideoEligible && (
            <button type="button" data-testid="hero-playback-toggle" onClick={togglePlayback}
              aria-label={isVideoPlaying ? 'Tạm dừng video nền' : 'Phát video nền'}
              className="inline-flex h-11 w-11 items-center justify-center border-l border-white/30 text-base focus-visible:outline-2 focus-visible:outline-white">
              <span aria-hidden="true">{isVideoPlaying ? 'Ⅱ' : '▶'}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

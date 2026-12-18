'use client';

import { useState, useEffect, useRef, useCallback, createContext, useContext } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSafePathname } from '@/lib/routes/useSafePathname';
import { BrandLogo } from '@/components/brand/BrandLogo';
import LogoutButton from '@/components/LogoutButton';
import LogoutDialog from '@/components/LogoutDialog';
import { webLogout } from '@/lib/authApi';
import { AuthStorage } from '@/features/auth/session/authSession';
import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  canAccessTravelerActions,
  getRoleWorkspaceDestination,
  isOperatorActive,
  isOperatorAwaitingSignature,
} from '@/features/auth/routing/roleNavigation';
import { WorkspaceNotificationBell } from '@/features/notifications/WorkspaceNotificationBell';
import {
  getTravelerProfile,
  TRAVELER_PROFILE_UPDATED_EVENT,
  type TravelerProfileDto,
} from '@/features/account/profile/travelerProfileApi';
import { ROUTES } from '@/lib/routes';
import { publicNavigationEn } from './resources/en';
import { publicNavigationVi } from './resources/vi';

export const PersistentHeaderContext = createContext<boolean>(false);

interface PublicNavigationProps {
  isLanding?: boolean;
  locale?: 'vi' | 'en';
}

interface DesktopNavItem {
  key: string;
  href: string;
  label: string;
  isAnchor?: boolean;
}

export function PublicNavigation({ isLanding = false, locale }: PublicNavigationProps = {}) {
  const isNestedUnderPersistentLayout = useContext(PersistentHeaderContext);
  const pathname = useSafePathname();
  const router = useRouter();

  const [messengerState, setMessengerState] = useState({ expanded: false, unread: 0 });
  useEffect(() => {
    const update = (event: Event) => setMessengerState((event as CustomEvent<{ expanded: boolean; unread: number }>).detail);
    window.addEventListener('tripmate:messenger-state', update);
    return () => window.removeEventListener('tripmate:messenger-state', update);
  }, []);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  // Partner Dropdown & Logout dialog states
  const [isPartnerMenuOpen, setIsPartnerMenuOpen] = useState(false);
  const [isLogoutDialogOpen, setIsLogoutDialogOpen] = useState(false);
  const partnerMenuRef = useRef<HTMLDivElement>(null);
  const partnerButtonRef = useRef<HTMLButtonElement>(null);

  // Desktop navigation sliding pill indicator state
  const navRef = useRef<HTMLElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const hoverPillRef = useRef<HTMLSpanElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [clickedKey, setClickedKey] = useState<string | null>(null);
  const [isDestinationsActive, setIsDestinationsActive] = useState(false);
  const [prevPathname, setPrevPathname] = useState(pathname);

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setClickedKey(null);
  }

  // Scroll listener for landing progress & header appearance
  useEffect(() => {
    function handleScroll() {
      const scrollY = window.scrollY;
      setIsScrolled(scrollY > 20);
      if (isLanding) {
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        if (maxScroll > 0) {
          setScrollProgress(Math.min(1, Math.max(0, scrollY / maxScroll)));
        }
      }
    }
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isLanding]);

  // Mobile drawer keyboard & scroll locks
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    closeButtonRef.current?.focus({ preventScroll: true });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isDrawerOpen]);

  // Dropdown dismissal: outside click & Escape key
  useEffect(() => {
    if (!isPartnerMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (partnerMenuRef.current && !partnerMenuRef.current.contains(event.target as Node)) {
        setIsPartnerMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsPartnerMenuOpen(false);
        partnerButtonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPartnerMenuOpen]);

  // Session & Profile
  const { status, context } = useWebSession();
  const [travelerProfile, setTravelerProfile] = useState<TravelerProfileDto | null>(null);
  const profileRevision = useRef(0);

  useEffect(() => {
    if (status !== 'authenticated' || context?.role !== 'Traveler') return;
    const userId = context.userId;
    let active = true;
    const requestRevision = profileRevision.current;
    void getTravelerProfile()
      .then((profile) => {
        if (active && profileRevision.current === requestRevision && profile.userId === userId) {
          setTravelerProfile(profile);
        }
      })
      .catch(() => {});

    function onProfileUpdated(event: Event) {
      const profile = (event as CustomEvent<TravelerProfileDto>).detail;
      if (profile?.userId === userId) {
        profileRevision.current++;
        setTravelerProfile(profile);
      }
    }
    window.addEventListener(TRAVELER_PROFILE_UPDATED_EVENT, onProfileUpdated);
    return () => {
      active = false;
      window.removeEventListener(TRAVELER_PROFILE_UPDATED_EVENT, onProfileUpdated);
    };
  }, [status, context?.role, context?.userId]);

  const currentTravelerProfile =
    context?.role === 'Traveler' && travelerProfile?.userId === context.userId
      ? travelerProfile
      : null;

  const displayName = context
    ? currentTravelerProfile?.fullName?.trim() || context.fullName.trim() || context.email
    : '';

  const handlePartnerLogoutConfirm = async () => {
    try {
      await webLogout();
    } catch {
      // BR-13: always clear local session even if server-side sign-out fails.
    } finally {
      AuthStorage.clear();
      setIsLogoutDialogOpen(false);
      router.replace(ROUTES.signIn);
      router.refresh();
    }
  };

  const resolvedLocale = locale ?? 'vi';
  const strings = resolvedLocale === 'en' ? publicNavigationEn : publicNavigationVi;
  const drawerStrings = strings.drawer;

  const isOperatorApproved = isOperatorActive(context);
  const isOperatorAwaitingContract = isOperatorAwaitingSignature(context);
  const showTravelerPlanningNav = canAccessTravelerActions(status, context);
  const operatorDestination = getRoleWorkspaceDestination(context);

  const isHome = isLanding || pathname === '/' || pathname === '';

  useEffect(() => {
    if (!isHome) return;
    const syncDestinations = (fromScroll = false) => {
      const hashMatches = window.location.hash === '#destinations';
      const section = document.getElementById('destinations');
      if (section) {
        const rect = section.getBoundingClientRect();
        const inView = rect.top <= 180 && rect.bottom > 100;
        if (inView) {
          setIsDestinationsActive(true);
        } else if (fromScroll && rect.top > 220) {
          setIsDestinationsActive(false);
        } else {
          setIsDestinationsActive(hashMatches);
        }
        return;
      }
      setIsDestinationsActive(hashMatches);
    };
    const onScroll = () => syncDestinations(true);
    const onHashChange = () => syncDestinations(false);
    const frame = requestAnimationFrame(() => syncDestinations(false));
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [isHome, pathname]);

  const activeRouteKey = isHome
    ? isDestinationsActive
      ? 'destinations'
      : null
    : pathname.startsWith('/pois')
    ? 'pois'
    : pathname.startsWith('/stays') || pathname.startsWith('/services')
    ? 'services'
    : pathname.startsWith('/plan')
    ? 'plan'
    : pathname.startsWith('/weather')
    ? 'weather'
    : pathname.startsWith('/tours')
    ? 'tours'
    : pathname.startsWith('/itinerar')
    ? 'itineraries'
    : null;

  const selectedKey = clickedKey ?? activeRouteKey;

  const updateActivePill = useCallback((key: string | null, animated = true) => {
    const pill = pillRef.current;
    if (!pill) return;
    if (!key) {
      pill.style.opacity = '0';
      return;
    }
    const el = itemRefs.current.get(key);
    if (el) {
      if (!animated) {
        pill.style.transition = 'none';
      }
      pill.style.left = `${el.offsetLeft}px`;
      pill.style.top = `${el.offsetTop}px`;
      pill.style.width = `${el.offsetWidth}px`;
      pill.style.height = `${el.offsetHeight}px`;
      pill.style.opacity = '1';
      if (!animated) {
        void pill.offsetHeight;
        pill.style.transition = '';
      }
    } else {
      pill.style.opacity = '0';
    }
  }, []);

  const updateHoverPill = useCallback((key: string | null) => {
    const hoverPill = hoverPillRef.current;
    if (!hoverPill) return;
    if (!key || key === selectedKey) {
      hoverPill.style.opacity = '0';
      return;
    }
    const el = itemRefs.current.get(key);
    if (el) {
      hoverPill.style.left = `${el.offsetLeft}px`;
      hoverPill.style.top = `${el.offsetTop}px`;
      hoverPill.style.width = `${el.offsetWidth}px`;
      hoverPill.style.height = `${el.offsetHeight}px`;
      hoverPill.style.opacity = '1';
    } else {
      hoverPill.style.opacity = '0';
    }
  }, [selectedKey]);

  useEffect(() => {
    if (!selectedKey) {
      updateActivePill(null);
      return;
    }

    // Cross-page slide continuity: check if an origin position was stored before page transition
    let originData: { key: string; left: number; top: number; width: number; height: number } | null = null;
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        const raw = sessionStorage.getItem('tripmate_nav_origin');
        const target = sessionStorage.getItem('tripmate_nav_target');
        if (raw && target === selectedKey) {
          originData = JSON.parse(raw);
        }
        sessionStorage.removeItem('tripmate_nav_origin');
        sessionStorage.removeItem('tripmate_nav_target');
      }
    } catch {}

    const pill = pillRef.current;
    const targetEl = itemRefs.current.get(selectedKey);

    if (pill && targetEl) {
      if (originData && originData.key !== selectedKey) {
        pill.style.transition = 'none';
        pill.style.left = `${originData.left}px`;
        pill.style.top = `${originData.top}px`;
        pill.style.width = `${originData.width}px`;
        pill.style.height = `${originData.height}px`;
        pill.style.opacity = '1';

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            pill.style.transition = '';
            pill.style.left = `${targetEl.offsetLeft}px`;
            pill.style.top = `${targetEl.offsetTop}px`;
            pill.style.width = `${targetEl.offsetWidth}px`;
            pill.style.height = `${targetEl.offsetHeight}px`;
          });
        });
      } else {
        updateActivePill(selectedKey);
      }
    }

    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        updateActivePill(selectedKey);
      });
    }
  }, [selectedKey, updateActivePill]);

  useEffect(() => {
    function handleResize() {
      if (window.innerWidth >= 1280) {
        setIsDrawerOpen(false);
      }
      updateActivePill(selectedKey, false);
      if (hoveredKey && hoveredKey !== selectedKey) {
        updateHoverPill(hoveredKey);
      }
    }
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [hoveredKey, selectedKey, updateActivePill, updateHoverPill]);

  // Primary navigation tabs (matching the approved header visual reference)
  const navItems: DesktopNavItem[] = [
    { key: 'pois', href: ROUTES.pois, label: strings.links.explore },
    { key: 'services', href: ROUTES.services, label: 'Dịch vụ' },
    {
      key: 'destinations',
      href: isLanding ? '#destinations' : `${ROUTES.home}#destinations`,
      label: strings.links.destinations,
      isAnchor: isLanding,
    },
    ...(showTravelerPlanningNav
      ? [{ key: 'plan', href: ROUTES.plan, label: strings.links.smartItinerary }]
      : []),
    ...(context?.role === 'Traveler'
      ? [{ key: 'itineraries', href: ROUTES.myItineraries, label: strings.links.myItineraries }]
      : []),
    { key: 'weather', href: ROUTES.weather, label: strings.links.weatherForecast },
    { key: 'tours', href: ROUTES.tours, label: strings.links.localTours },
  ];

  if (isNestedUnderPersistentLayout) {
    return null;
  }

  return (
    <>
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-200 px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3 ${
        isScrolled
          ? 'border-b border-[#E5E0D8]/90 bg-[#F8F6F1]/95 backdrop-blur-md shadow-xs'
          : 'border-b border-[#E5E0D8]/60 bg-[#F8F6F1]'
      }`}
    >
      {/* Landing Scroll Progress Indicator */}
      {isLanding && (
        <div
          className="absolute bottom-0 left-0 h-[2.5px] bg-[#174B4A] transition-transform duration-75 origin-left"
          style={{ transform: `scaleX(${scrollProgress})`, width: '100%' }}
          aria-hidden="true"
        />
      )}

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 xl:gap-3 min-[1420px]:grid min-[1420px]:grid-cols-[1fr_auto_1fr] min-[1420px]:items-center min-[1420px]:gap-4">
        {/* Brand Logo */}
        <Link
          href={ROUTES.home}
          onClick={() => {
            setIsDestinationsActive(false);
            setClickedKey(null);
            updateActivePill(null);
          }}
          aria-label={strings.brandAria}
          className="shrink-0 rounded-lg p-1 min-[1420px]:justify-self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
        >
          <BrandLogo />
        </Link>

        {/* Desktop Primary Navigation with Fluid Sliding Pill & Translucent Hover Preview */}
        <nav
          ref={navRef}
          onMouseLeave={() => {
            setHoveredKey(null);
            updateHoverPill(null);
          }}
          className="relative hidden shrink-0 items-center gap-0.5 rounded-full border border-[#E5E0D8]/90 bg-[#EFECE4]/85 p-1 xl:flex min-[1420px]:justify-self-center"
          aria-label={strings.navAria}
        >
          {/* Active Sliding Pill Indicator (Solid White) */}
          <span
            ref={pillRef}
            aria-hidden="true"
            data-testid="nav-sliding-pill"
            className="absolute rounded-full bg-white shadow-xs border border-[#E5E0D8]/90 pointer-events-none z-0 nav-sliding-pill opacity-0"
          />

          {/* Translucent Hover Indicator Pill */}
          <span
            ref={hoverPillRef}
            aria-hidden="true"
            data-testid="nav-hover-pill"
            className="absolute rounded-full bg-white/55 backdrop-blur-xs border border-white/50 pointer-events-none z-0 nav-hover-pill opacity-0"
          />

          {navItems.map((item) => {
            const isSelected = selectedKey === item.key;
            const isHovered = hoveredKey === item.key && !isSelected;
            const linkClassName = `relative z-10 whitespace-nowrap rounded-full px-2.5 2xl:px-3.5 py-1.5 text-xs transition-colors duration-200 btn-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A] ${
              isSelected
                ? 'font-bold text-[#103B39]'
                : isHovered
                ? 'font-semibold text-[#1C2928]'
                : 'font-semibold text-[#1C2928]/70'
            }`;

            const commonProps = {
              ref: (el: HTMLElement | null) => {
                if (el) itemRefs.current.set(item.key, el);
                else itemRefs.current.delete(item.key);
              },
              onMouseEnter: () => {
                setHoveredKey(item.key);
                updateHoverPill(item.key);
              },
              onClick: () => {
                setHoveredKey(null);
                updateHoverPill(null);
                try {
                  if (typeof window !== 'undefined' && window.sessionStorage) {
                    const el = itemRefs.current.get(item.key);
                    if (el) {
                      sessionStorage.setItem(
                        'tripmate_nav_origin',
                        JSON.stringify({
                          key: item.key,
                          left: el.offsetLeft,
                          top: el.offsetTop,
                          width: el.offsetWidth,
                          height: el.offsetHeight,
                        })
                      );
                      sessionStorage.setItem('tripmate_nav_target', item.key);
                    }
                  }
                } catch {}
                if (item.key === 'destinations' && isHome) {
                  setIsDestinationsActive(true);
                  document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
                setClickedKey(item.key);
                updateActivePill(item.key, true);
              },
              'aria-current': isSelected ? ('page' as const) : undefined,
              className: linkClassName,
            };

            if (item.key === 'messages') return <button key={item.key} {...commonProps} type="button" data-messenger-toggle aria-label="Mở tin nhắn" onClick={() => window.dispatchEvent(new Event('tripmate:toggle-messenger'))}>{item.label}</button>;
            return item.isAnchor ? (
              <a key={item.key} href={item.href} {...commonProps}>
                {item.label}
              </a>
            ) : (
              <Link key={item.key} href={item.href} {...commonProps}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop & Mobile Account / Session Actions */}
        <div className="flex shrink-0 items-center justify-end gap-2 min-[1420px]:justify-self-end">
          {context && pathname !== ROUTES.messages && <button type="button" data-messenger-toggle aria-expanded={messengerState.expanded} aria-controls="tripmate-messenger-picker" className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-brand-teal transition hover:bg-brand-lightTeal focus-visible:outline-2 focus-visible:outline-offset-2 sm:hidden" aria-label="Mở tin nhắn" title="Tin nhắn" onClick={() => window.dispatchEvent(new Event('tripmate:toggle-messenger'))}><span className="material-symbols-outlined text-[20px]" aria-hidden="true">forum</span>{messengerState.unread > 0 && <span aria-label={`${messengerState.unread} tin chưa đọc`} className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{messengerState.unread > 99 ? '99+' : messengerState.unread}</span>}</button>}
          {context?.role === 'Traveler' && !context.mustChangePassword && (
            <WorkspaceNotificationBell key={context.userId} role="Traveler" />
          )}
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          {context && pathname !== ROUTES.messages && <button type="button" data-messenger-toggle aria-expanded={messengerState.expanded} aria-controls="tripmate-messenger-picker" className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-brand-teal transition hover:bg-brand-lightTeal focus-visible:outline-2 focus-visible:outline-offset-2" aria-label="Mở tin nhắn" title="Tin nhắn" onClick={() => window.dispatchEvent(new Event('tripmate:toggle-messenger'))}><span className="material-symbols-outlined text-[20px]" aria-hidden="true">forum</span>{messengerState.unread > 0 && <span aria-label={`${messengerState.unread} tin chưa đọc`} className="absolute -right-1 -top-1 rounded-full bg-red-600 px-1.5 text-[10px] font-bold text-white">{messengerState.unread > 99 ? '99+' : messengerState.unread}</span>}</button>}
          {status === 'authenticated' ? (
            <div className="flex shrink-0 items-center gap-2">
              {context?.role === 'TourOperator' ? (
                /* Role-Aware Tour Operator Dropdown Menu */
                <div className="relative" ref={partnerMenuRef}>
                  <button
                    ref={partnerButtonRef}
                    type="button"
                    onClick={() => setIsPartnerMenuOpen((prev) => !prev)}
                    aria-expanded={isPartnerMenuOpen}
                    aria-haspopup="menu"
                    aria-label={strings.account.partnerMenuAria}
                    className="flex items-center gap-2 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] px-3.5 py-1.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#d5e7dc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A] cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      storefront
                    </span>
                    <span className="max-w-[120px] truncate">{displayName}</span>
                    <span className="rounded-md bg-teal-700/10 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                      {strings.account.operatorRoleBadge}
                    </span>
                    <span
                      className={`material-symbols-outlined text-base transition-transform duration-200 ${
                        isPartnerMenuOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </button>

                  {isPartnerMenuOpen && (
                    <div
                      role="menu"
                      aria-label={strings.account.partnerMenuAria}
                      className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-black/5 z-50 animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="px-3 py-2 border-b border-slate-100">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          {strings.account.operatorRoleBadge}
                        </p>
                        <p className="text-xs font-bold text-slate-800 truncate mt-0.5">
                          {displayName}
                        </p>
                      </div>

                      <div className="py-1">
                        {isOperatorApproved ? (
                          <>
                            <Link
                              href={ROUTES.partner.dashboard}
                              role="menuitem"
                              onClick={() => setIsPartnerMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-teal-50 hover:text-[#174B4A]"
                            >
                              <span
                                className="material-symbols-outlined text-base text-[#174B4A]"
                                aria-hidden="true"
                              >
                                dashboard
                              </span>
                              <span>{strings.account.partnerWorkspace}</span>
                            </Link>
                            <Link
                              href={ROUTES.partner.profile}
                              role="menuitem"
                              onClick={() => setIsPartnerMenuOpen(false)}
                              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-teal-50 hover:text-[#174B4A]"
                            >
                              <span
                                className="material-symbols-outlined text-base text-slate-500"
                                aria-hidden="true"
                              >
                                domain
                              </span>
                              <span>{strings.account.partnerProfile}</span>
                            </Link>
                          </>
                        ) : isOperatorAwaitingContract ? (
                          <Link
                            href={ROUTES.partner.contract}
                            role="menuitem"
                            onClick={() => setIsPartnerMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-50"
                          >
                            <span
                              className="material-symbols-outlined text-base text-amber-600"
                              aria-hidden="true"
                            >
                              draw
                            </span>
                            <span>{strings.account.partnerContract}</span>
                          </Link>
                        ) : (
                          <Link
                            href={ROUTES.partner.application}
                            role="menuitem"
                            onClick={() => setIsPartnerMenuOpen(false)}
                            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-50"
                          >
                            <span
                              className="material-symbols-outlined text-base text-amber-600"
                              aria-hidden="true"
                            >
                              pending_actions
                            </span>
                            <span>{strings.account.partnerApplication}</span>
                          </Link>
                        )}

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsPartnerMenuOpen(false);
                            setIsLogoutDialogOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-base text-rose-600" aria-hidden="true">
                            logout
                          </span>
                          <span>{strings.account.logOut}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : context?.role === 'Administrator' ? (
                <Link
                  href={ROUTES.admin.dashboard}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    admin_panel_settings
                  </span>
                  <span className="max-w-[120px] truncate">{displayName}</span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {strings.account.adminRoleBadge}
                  </span>
                </Link>
              ) : context?.role === 'Staff' ? (
                <Link
                  href={ROUTES.admin.staffDashboard}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    badge
                  </span>
                  <span className="max-w-[120px] truncate">{displayName}</span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {strings.account.staffRoleBadge}
                  </span>
                </Link>
              ) : context?.role === 'ServiceProvider' ? (
                <Link
                  href={ROUTES.provider.bookings}
                  className="flex items-center gap-2 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] px-3.5 py-1.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#d5e7dc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
                >
                  <span className="material-symbols-outlined text-base" aria-hidden="true">
                    room_service
                  </span>
                  <span className="max-w-[120px] truncate">{displayName}</span>
                  <span className="rounded-md bg-teal-700/10 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800">
                    {strings.account.providerRoleBadge}
                  </span>
                </Link>
              ) : (
                <Link
                  href={ROUTES.account.profile}
                  aria-label={strings.account.profileAria}
                  className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#CBE0D4] bg-[#E8F0EA]/90 px-3 text-xs font-semibold text-[#103B39] transition hover:bg-[#dcebe1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
                >
                  {currentTravelerProfile?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentTravelerProfile.avatarUrl}
                      alt=""
                      className="h-6 w-6 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-base" aria-hidden="true">
                      account_circle
                    </span>
                  )}
                  <span className="max-w-[100px] 2xl:max-w-[145px] truncate">{displayName}</span>
                </Link>
              )}

              {context?.role !== 'TourOperator' && <LogoutButton />}
            </div>
          ) : status === 'restoring' ? (
            <div
              role="status"
              aria-label={strings.account.restoringAria}
              className="h-9 w-24 animate-pulse rounded-full bg-gray-200"
            >
              <span className="sr-only">{strings.account.restoringSrText}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href={ROUTES.signIn}
                className="inline-flex h-9 items-center rounded-full px-3.5 text-xs font-semibold text-[#1C2928] hover:bg-[#EFECE4] hover:text-[#103B39] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
              >
                {strings.account.signIn}
              </Link>
              <Link
                href={ROUTES.register}
                className="inline-flex h-9 items-center rounded-full bg-[#174B4A] text-white px-4 text-xs font-semibold shadow-xs hover:bg-[#103B39] transition btn-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
              >
                {strings.account.register}
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Button */}
        <div className="flex shrink-0 items-center gap-2 xl:hidden">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-label={drawerStrings.openAria}
            className="p-2 rounded-xl text-[#1C2928] hover:bg-[#EFECE4] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
          >
            <span className="material-symbols-outlined text-2xl">menu</span>
          </button>
        </div>
        </div>
      </div>
    </header>

      {/* Tour Operator Logout Confirmation Dialog */}
      <LogoutDialog
        open={isLogoutDialogOpen}
        onClose={() => setIsLogoutDialogOpen(false)}
        onConfirm={handlePartnerLogoutConfirm}
      />

      {/* Accessible Mobile Drawer (rendered outside <header> so header backdrop-filter never traps fixed positioning) */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-50 xl:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={drawerStrings.navAria}
          data-lenis-prevent
        >
          <div
            className="fixed inset-0 bg-[#1C2928]/40 backdrop-blur-xs transition-opacity"
            onClick={() => setIsDrawerOpen(false)}
            aria-hidden="true"
          />

          <div
            ref={drawerRef}
            className="fixed inset-y-0 right-0 z-10 w-full max-w-xs rounded-l-2xl bg-[#F8F6F1] shadow-2xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col justify-between overflow-y-auto"
          >
            <div>
              {/* Drawer Top Header */}
              <div className="flex items-center justify-between pb-6 border-b border-[#E5E0D8]">
                <BrandLogo />
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setIsDrawerOpen(false)}
                  aria-label={drawerStrings.closeAria}
                  className="p-2 rounded-xl text-[#1C2928] hover:bg-[#EFECE4] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
                >
                  <span className="material-symbols-outlined text-2xl">close</span>
                </button>
              </div>

              {/* Drawer Navigation Links */}
              <nav className="py-6 space-y-1">
                <Link
                  href={ROUTES.pois}
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                >
                  <span className="material-symbols-outlined text-xl text-[#174B4A]">explore</span>
                  <div>
                    <div>{strings.links.explore}</div>
                    <div className="text-[10px] font-normal text-[#5B6E69]">
                      {drawerStrings.poisDesc}
                    </div>
                  </div>
                </Link>

                <Link
                  href={ROUTES.services}
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                >
                  <span className="material-symbols-outlined text-xl text-[#174B4A]">storefront</span>
                  <div>
                    <div>{strings.links.services}</div>
                    <div className="text-[10px] font-normal text-[#5B6E69]">
                      {drawerStrings.servicesDesc}
                    </div>
                  </div>
                </Link>

                <a
                  href={isLanding ? '#destinations' : `${ROUTES.home}#destinations`}
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                >
                  <span className="material-symbols-outlined text-xl text-[#174B4A]">location_on</span>
                  <div>
                    <div>{strings.links.destinations}</div>
                    <div className="text-[10px] font-normal text-[#5B6E69]">
                      {drawerStrings.destinationsDesc}
                    </div>
                  </div>
                </a>

                {showTravelerPlanningNav && (
                  <Link
                    href={ROUTES.plan}
                    onClick={() => setIsDrawerOpen(false)}
                    className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                  >
                    <span className="material-symbols-outlined text-xl text-[#174B4A]">calendar_month</span>
                    <div>
                      <div>{strings.links.smartItinerary}</div>
                      <div className="text-[10px] font-normal text-[#5B6E69]">
                        {drawerStrings.planDesc}
                      </div>
                    </div>
                  </Link>
                )}


                <Link
                  href={ROUTES.weather}
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                >
                  <span className="material-symbols-outlined text-xl text-[#174B4A]">partly_cloudy_day</span>
                  <div>
                    <div>{strings.links.weatherForecast}</div>
                    <div className="text-[10px] font-normal text-[#5B6E69]">
                      {drawerStrings.weatherForecastDesc}
                    </div>
                  </div>
                </Link>

                <Link
                  href={ROUTES.tours}
                  onClick={() => setIsDrawerOpen(false)}
                  className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                >
                  <span className="material-symbols-outlined text-xl text-[#174B4A]">tour</span>
                  <div>
                    <div>{strings.links.localTours}</div>
                    <div className="text-[10px] font-normal text-[#5B6E69]">
                      {drawerStrings.toursDesc}
                    </div>
                  </div>
                </Link>

                {context?.role === 'Traveler' && (
                  <Link
                    href={ROUTES.myItineraries}
                    onClick={() => setIsDrawerOpen(false)}
                    className="flex items-center gap-3.5 p-3 rounded-xl text-sm font-bold text-[#1C2928] hover:bg-[#EFECE4] transition btn-press"
                  >
                    <span className="material-symbols-outlined text-xl text-[#174B4A]">receipt_long</span>
                    <div>
                      <div>{strings.links.myItineraries}</div>
                      <div className="text-[10px] font-normal text-[#5B6E69]">
                        {drawerStrings.myItinerariesDesc}
                      </div>
                    </div>
                  </Link>
                )}
                {context && pathname !== ROUTES.messages && <button type="button" data-messenger-toggle onClick={() => { setIsDrawerOpen(false); window.dispatchEvent(new Event('tripmate:toggle-messenger')); }} className="flex items-center gap-3.5 rounded-xl p-3 text-sm font-bold text-brand-textPrimary transition hover:bg-brand-lightTeal"><span className="material-symbols-outlined text-xl text-brand-teal" aria-hidden="true">forum</span>Tin nhắn</button>}
              </nav>
            </div>

            {/* Drawer Bottom Session Actions */}
            <div className="pt-6 border-t border-[#E5E0D8] space-y-3">
              {status === 'authenticated' ? (
                <div className="space-y-3">
                  {context?.role === 'TourOperator' ? (
                    <Link
                      href={operatorDestination}
                      onClick={() => setIsDrawerOpen(false)}
                      className="w-full flex items-center gap-2 p-3 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] text-xs font-bold text-[#174B4A]"
                    >
                      <span className="material-symbols-outlined text-base">
                        {isOperatorAwaitingContract ? 'draw' : 'storefront'}
                      </span>
                      <span className="truncate">{displayName}</span>
                    </Link>
                  ) : context?.role === 'Administrator' ? (
                    <Link
                      href={ROUTES.admin.dashboard}
                      onClick={() => setIsDrawerOpen(false)}
                      className="w-full flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                    >
                      <span className="material-symbols-outlined text-base">admin_panel_settings</span>
                      <span className="truncate">{displayName}</span>
                    </Link>
                  ) : context?.role === 'Staff' ? (
                    <Link
                      href={ROUTES.admin.staffDashboard}
                      onClick={() => setIsDrawerOpen(false)}
                      className="w-full flex items-center gap-2 p-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                    >
                      <span className="material-symbols-outlined text-base">badge</span>
                      <span className="truncate">{displayName}</span>
                    </Link>
                  ) : context?.role === 'ServiceProvider' ? (
                    <Link
                      href={ROUTES.provider.bookings}
                      onClick={() => setIsDrawerOpen(false)}
                      className="w-full flex items-center gap-2 p-3 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] text-xs font-bold text-[#174B4A]"
                    >
                      <span className="material-symbols-outlined text-base">room_service</span>
                      <span className="truncate">{displayName}</span>
                    </Link>
                  ) : (
                    <Link
                      href={ROUTES.account.profile}
                      onClick={() => setIsDrawerOpen(false)}
                      className="w-full flex items-center gap-2 p-3 rounded-xl border border-[#B2D6C4] bg-[#E8F0EA] text-xs font-bold text-[#174B4A]"
                    >
                      <span className="material-symbols-outlined text-base">account_circle</span>
                      <span className="truncate">{displayName}</span>
                    </Link>
                  )}
                  {context?.role === 'TourOperator' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDrawerOpen(false);
                        setIsLogoutDialogOpen(true);
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-base" aria-hidden="true">
                        logout
                      </span>
                      <span>{strings.account.logOut}</span>
                    </button>
                  ) : (
                    <LogoutButton className="w-full justify-center h-10" />
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <Link
                    href={ROUTES.signIn}
                    onClick={() => setIsDrawerOpen(false)}
                    className="w-full block text-center py-2.5 rounded-xl border border-[#D5CEBF] text-xs font-bold text-[#1C2928] bg-white hover:bg-[#EFECE4] transition"
                  >
                    {strings.account.signIn}
                  </Link>
                  <Link
                    href={ROUTES.register}
                    onClick={() => setIsDrawerOpen(false)}
                    className="w-full block text-center py-2.5 rounded-xl bg-[#174B4A] text-white text-xs font-bold shadow-xs hover:bg-[#103B39] transition"
                  >
                    {strings.account.register}
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

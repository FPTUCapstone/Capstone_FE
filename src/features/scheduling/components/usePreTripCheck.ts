'use client';

import { useEffect, useState } from 'react';

import { getItineraryPreTripCheck } from '../services/schedulingApi';
import { vietnamDayKey, type ItineraryDetailDto, type PreTripCheckDto } from '../types/schedulingTypes';

const DAY_MS = 24 * 60 * 60 * 1000;

/** TM-234 spec §9: only an Active itinerary whose first visit is today or tomorrow (Vietnam time) is checked. */
export function isPreTripCheckDue(itinerary: ItineraryDetailDto, now: Date = new Date()): boolean {
  if (itinerary.status !== 'Active') return false;
  const firstVisit = itinerary.items.find((item) => item.kind === 'Visit');
  const tripDay = vietnamDayKey(firstVisit?.plannedArrival);
  if (!tripDay) return false;
  const today = vietnamDayKey(now.toISOString());
  const tomorrow = vietnamDayKey(new Date(now.getTime() + DAY_MS).toISOString());
  return tripDay === today || tripDay === tomorrow;
}

/**
 * Asks for the pre-trip check of the version on screen, again whenever a stop swap creates a new version. Every
 * failure (and an itinerary that is not due) is `null`, so the page simply shows no banner.
 */
export function usePreTripCheck(itinerary: ItineraryDetailDto | null): PreTripCheckDto | null {
  const [answer, setAnswer] = useState<{ itineraryId: number; check: PreTripCheckDto | null } | null>(null);
  const dueItineraryId = itinerary !== null && isPreTripCheckDue(itinerary) ? itinerary.itineraryId : null;

  useEffect(() => {
    if (dueItineraryId === null) return;

    const controller = new AbortController();
    let active = true;
    getItineraryPreTripCheck(dueItineraryId, { signal: controller.signal })
      .then((check) => {
        if (active) setAnswer({ itineraryId: dueItineraryId, check });
      })
      .catch(() => {
        // An abort or any other failure shows no banner.
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [dueItineraryId]);

  return answer !== null && answer.itineraryId === dueItineraryId ? answer.check : null;
}

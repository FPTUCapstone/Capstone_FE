import { cheapestIndexes } from '@/features/price-comparison/compareHelpers';
import type { CompareColumn, CompareRow } from '@/features/price-comparison/PriceCompareDialog';
import { formatDateTime, formatVnd } from '@/features/hotel-service-provider/utils/formatters';

import { stayLocationText, type ServiceOffer, type StayInquiry } from './stayApi';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole nights the offer covers; a stay is at least one night. */
export function countOfferNights(offer: ServiceOffer): number {
  const span = (new Date(offer.endsAtUtc).getTime() - new Date(offer.startsAtUtc).getTime()) / DAY_MS;
  return Number.isFinite(span) ? Math.max(1, Math.round(span)) : 1;
}

type InquiryWithOffer = StayInquiry & { offer: ServiceOffer };

/** The requests whose offer can still be taken; an expired, withdrawn or accepted offer is not compared. */
export function comparableOffers(inquiries: StayInquiry[]): InquiryWithOffer[] {
  return inquiries.filter((item): item is InquiryWithOffer => item.offer?.status === 'Open');
}

export interface StayOfferComparison {
  columns: CompareColumn[];
  rows: CompareRow[];
  note: string;
}

/**
 * The table of the chosen hotel offers. The price per room per night evens out offers for a different number
 * of rooms or nights, so it is the fair basis when the totals cannot be compared directly.
 */
export function buildStayOfferComparison(chosen: StayInquiry[]): StayOfferComparison {
  const inquiries = comparableOffers(chosen);
  const offers = inquiries.map((item) => item.offer);
  const perRoomNight = offers.map((offer) =>
    Math.round(offer.totalPrice / Math.max(1, offer.quantity) / countOfferNights(offer)));

  const locations = inquiries.map((item) =>
    stayLocationText(item.facilityAddress, item.offer.fulfilmentLocationLabel),
  );
  const locationRow: CompareRow[] = locations.some(Boolean)
    ? [{ label: 'Địa điểm', values: locations.map((loc) => loc ?? '—') }]
    : [];

  return {
    columns: inquiries.map((item) => ({
      id: String(item.id),
      title: item.facilityName,
      subtitle: item.offer.serviceName,
    })),
    rows: [
      ...locationRow,
      {
        label: 'Tổng giá',
        values: offers.map((offer) => formatVnd(offer.totalPrice)),
        bestIndexes: cheapestIndexes(offers.map((offer) => offer.totalPrice)),
      },
      {
        label: 'Giá mỗi phòng mỗi đêm',
        values: perRoomNight.map((value) => formatVnd(value)),
        bestIndexes: cheapestIndexes(perRoomNight),
      },
      {
        label: 'Số phòng × số đêm',
        values: offers.map((offer) => `${offer.quantity} phòng × ${countOfferNights(offer)} đêm`),
      },
      {
        label: 'Thanh toán trực tuyến',
        values: offers.map((offer) =>
          offer.amountDueOnline > 0 ? formatVnd(offer.amountDueOnline) : 'Thanh toán tại chỗ'),
      },
      {
        label: 'Báo giá còn hiệu lực đến',
        values: offers.map((offer) => formatDateTime(offer.expiresAtUtc)),
      },
    ],
    note: 'Giá mỗi phòng mỗi đêm giúp so sánh công bằng khi số phòng hoặc số đêm khác nhau. Chỉ so sánh các báo giá bạn đã nhận trong TripMate.',
  };
}

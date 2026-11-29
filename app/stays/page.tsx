import { TravelServicesTabs } from '@/features/commercial-services/TravelServicesTabs';
import { StayCatalog } from '@/features/stays/TravelerStays';
import { positiveId } from '@/features/stays/stayApi';

export default async function StaysPage({ searchParams }: { searchParams: Promise<{ itineraryId?: string }> }) {
  const { itineraryId } = await searchParams;
  const parsedItineraryId = positiveId(itineraryId) ?? undefined;
  return (
    <>
      <TravelServicesTabs active="stays" itineraryId={parsedItineraryId} />
      <StayCatalog itineraryId={parsedItineraryId} />
    </>
  );
}

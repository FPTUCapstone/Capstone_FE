// Copied from Handoff/UC-52-update-poi-fe-brief.md section 2.2 (BE PR #230 contract).
// The raw JSON text is kept as a string so tests prove updatedAtUtc survives verbatim.
export const ADMIN_POI_DETAIL_JSON = `{
  "id": 42, "name": "My Khe Beach",
  "categoryId": 3, "categoryName": "Beach",
  "description": "A long beach.", "address": "Vo Nguyen Giap, Da Nang",
  "latitude": 16.061234, "longitude": 108.247654,
  "indoorOutdoor": "Outdoor", "averageVisitDurationMinutes": 90, "hasShelter": false,
  "status": "Active",
  "openingHours": [{ "dayOfWeek": 0, "openTime": "08:00:00", "closeTime": "18:00:00", "isClosed": false }, { "dayOfWeek": 1, "openTime": null, "closeTime": null, "isClosed": true }],
  "tagIds": [1, 4],
  "createdAtUtc": "2026-10-01T03:00:00+00:00",
  "updatedAtUtc": "2026-11-20T09:15:30.1234567+00:00",
  "commercialLinks": { "hasProviderLink": false, "commercialServiceCount": 0 },
  "references": { "activeItinerariesCount": 3, "activeRoutesCount": 1, "openCommercialBookingsCount": 0,
                  "hasActiveReferences": true, "referenceSnapshotToken": "9F2C0000000000000000000000000000000000000000000000000000000000AA" }
}`;

export const UPDATED_AT_VERBATIM = '2026-11-20T09:15:30.1234567+00:00';

import { describe, expect, it } from 'vitest';
import { isCommercialPoiCategory } from './poi-contract';

describe('isCommercialPoiCategory', () => {
  it.each([
    'Hotel', 'khách sạn', 'Vehicle', 'vehicle rental', 'Thuê xe',
    'Restaurant', 'nhà hàng', 'Food & Drink',
  ])('recognizes the pre-existing commercial alias %s', (name) => {
    expect(isCommercialPoiCategory(name)).toBe(true);
  });

  it.each([
    'VehicleRental', 'vehiclerental', 'VEHICLERENTAL',
    'Thuê phương tiện', 'thuê phương tiện', 'THUÊ PHƯƠNG TIỆN',
  ])('recognizes the BE PR #256 vehicle-rental alias %s added to PoiCategoryNames.VehicleRentalAliases', (name) => {
    expect(isCommercialPoiCategory(name)).toBe(true);
  });

  it.each(['Beach', 'Culture', 'Museum', 'Nature', undefined, ''])(
    'does not treat a non-commercial category %s as commercial',
    (name) => {
      expect(isCommercialPoiCategory(name)).toBe(false);
    },
  );
});

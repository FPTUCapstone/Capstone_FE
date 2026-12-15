import { expect, it } from 'vitest';
import { validGoogleMapsLink } from './poiGoogleMaps';

it.each(['https://www.google.com/maps/placebo', 'https://www.google.com/maps?foo=bar',
  'https://www.google.com/maps?cid=abc', 'https://www.google.com/maps/../url', 'https://maps.app.goo.gl.evil.com/abc'])(
  'rejects an invalid Maps destination %s', url => expect(validGoogleMapsLink(url)).toBe(false));

it.each(['https://www.google.com/maps?cid=18446744073709551614', 'https://maps.app.goo.gl/Abcd123?g_st=ic',
  'https://www.google.com/maps/search/?api=1&query=16%2C108', 'https://www.google.com/maps/place/Non+Nuoc/@16,108,17z'])(
  'accepts a Maps destination %s', url => expect(validGoogleMapsLink(url)).toBe(true));

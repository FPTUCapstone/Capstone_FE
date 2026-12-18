type Destination = {
  latitude: number;
  longitude: number;
  googleMapsUrl?: string | null;
  googlePlaceId?: string | null;
};

export function validPlaceId(value: string) {
  return /^[A-Za-z0-9_-]{1,255}$/.test(value);
}

export function validGoogleMapsLink(raw: string) {
  if (raw.length > 2048 || /[\s\\]/.test(raw) || Array.from(raw).some(c => c.charCodeAt(0) < 32)) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
        !raw.toLowerCase().startsWith('https://' + url.hostname + '/')) return false;
    if (url.hostname === 'maps.app.goo.gl') return /^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
    if (url.hostname === 'goo.gl') return /^\/maps\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
    const hasTarget = /[?&](?:cid=[1-9][0-9]{0,19}|(?:q|query)=[^&]+)(?:&|$)/.test(url.search);
    if (url.hostname === 'maps.google.com' && url.pathname === '/') return hasTarget;
    return ['www.google.com', 'google.com', 'maps.google.com', 'www.google.com.vn', 'maps.google.com.vn'].includes(url.hostname)
      && (/^\/maps\/(?:(?:place|search)\/[^/]|@-?[0-9])/.test(url.pathname)
        || (/^\/maps(?:\/search)?\/?$/.test(url.pathname) && hasTarget));
  } catch { return false; }
}

export function googleMapsDestination(poi: Destination): string {
  if (poi.googleMapsUrl && validGoogleMapsLink(poi.googleMapsUrl)) return poi.googleMapsUrl;
  const query = new URLSearchParams({ api: '1', query: poi.latitude + ',' + poi.longitude });
  if (poi.googlePlaceId && validPlaceId(poi.googlePlaceId)) query.set('query_place_id', poi.googlePlaceId);
  return 'https://www.google.com/maps/search/?' + query.toString();
}

import type { NextConfig } from 'next';
import { getApiProxyRewrites } from './src/lib/server/apiProxyRewrites';

const nextConfig: NextConfig = {
  // Cloudflare Quick Tunnel is used only for local PayOS callback verification.
  // Keeping the host in an environment variable avoids committing an ephemeral URL.
  allowedDevOrigins: process.env.NEXT_ALLOWED_DEV_ORIGINS
    ?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  // Proxy unmatched /api/v1/* requests to the backend so browser auth calls are same-origin.
  async rewrites() {
    const api = getApiProxyRewrites(process.env.TRIPMATE_API_BASE_URL);
    const origin = api[0]?.destination.split('/api/v1/')[0];
    const hubs = origin ? ['group-chat', 'direct-chat', 'notifications', 'operator-weather-safety'].map(name => ({ source: `/hubs/${name}/:path*`, destination: `${origin}/hubs/${name}/:path*` })) : [];
    return { beforeFiles: [], afterFiles: [], fallback: [...api, ...hubs] };
  },
};

export default nextConfig;

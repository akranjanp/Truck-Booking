import type { NextConfig } from 'next';

const backendProxyTarget = process.env.INTERNAL_API_URL?.replace(/\/api\/v1\/?$/, '') || 'http://localhost:5000';

const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendProxyTarget}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;

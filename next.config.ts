import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*',
        pathname: '/**',
      },
    ],
  },
  // 将 coze-coding-dev-sdk 重定向到本地兼容层
  turbopack: {
    resolveAlias: {
      'coze-coding-dev-sdk': './src/lib/coze-compat',
    },
  },
};

export default nextConfig;

import type { NextConfig } from 'next';
import path from 'path';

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
  // Vercel 构建用 webpack，也加上 alias
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      'coze-coding-dev-sdk': path.resolve(__dirname, 'src/lib/coze-compat.ts'),
    };
    return config;
  },
};

export default nextConfig;

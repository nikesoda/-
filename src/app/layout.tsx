import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: '伊匠项目部 AI 自动化工作台',
    template: '%s | 伊匠项目部 AI 自动化工作台',
  },
  description:
    '伊匠种草爆文是一款面向公众号运营者的爆款写作台：从产品资料到选题、软文、配图、终稿一气呵成。',
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}

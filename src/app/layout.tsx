import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ADLOOP \u2014 Autonomous Ad Optimization',
  description:
    'AI-powered autonomous ad optimization platform. Automate bidding, budgets, and creative testing across Meta, Google, and TikTok.',
  keywords: [
    'ad optimization',
    'meta ads',
    'google ads',
    'autonomous advertising',
    'AI marketing',
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-surface-50 font-sans text-surface-900 antialiased">
        {children}
      </body>
    </html>
  );
}

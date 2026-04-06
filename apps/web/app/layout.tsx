import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'AdPilot - AI Ad Optimization Agent',
  description: 'Autonomous AI agent that optimizes your Shopify ads on Meta 24/7',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}

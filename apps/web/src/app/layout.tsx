import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'MOS Tracker — Student Performance & Assessment Platform',
  description: 'Track student attendance, training batches, and final examination performance.'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-mos-bg text-slate-900 antialiased">{children}</body>
    </html>
  );
}

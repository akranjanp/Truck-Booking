import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TruckBharat — India’s Truck Booking Marketplace & Driver App',
  description:
    'Book verified mini trucks, Tata Ace, LCVs, 20ft & 32ft containers across India. Instant quotes, live GPS tracking, Digital LR/Bilty, E-Way Bill & GST invoices.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#ea580c',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className="font-sans antialiased bg-slate-50 text-slate-900 min-h-screen">{children}</body>
    </html>
  );
}

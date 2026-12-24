import type { Metadata, Viewport } from 'next';
import { Cinzel, Cormorant_Garamond, Inter } from 'next/font/google';
import './globals.css';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-cinzel',
  display: 'swap',
});

const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-cormorant',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'DG Winter Wonderland — Christmas, Written in D & G.',
  description:
    'A real-time frosted winter 3D Christmas experience crafted entirely with code, icy WebGL shaders, snowfall, and D & G typography.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#071422',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cinzel.variable} ${cormorant.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <body
        className="bg-[#071422] text-[#F5FAFF] overflow-hidden selection:bg-[#7DD3FC]/30 selection:text-[#FFFFFF]"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}

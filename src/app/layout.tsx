import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import { DEFAULT_LOCALE } from '@/i18n/config';
import { getEnv } from '@/lib/env';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { CookieConsentBanner } from '@/components/ui/CookieConsentBanner';
import { THEME_INIT_SCRIPT } from '@/lib/theme/resolve';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta',
  display: 'swap',
  preload: true,
  adjustFontFallback: true,
});

export const metadata: Metadata = {
  metadataBase: new URL(getEnv().NEXT_PUBLIC_APP_URL),
  title: {
    default: 'Viewora — Explore More. Discover More.',
    template: '%s | Viewora',
  },
  description:
    'Privacy-first social intelligence platform to explore legitimately accessible public Instagram content, analyze profile performance, and unlock transparent AI analytics.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang={DEFAULT_LOCALE}
      className={`${inter.variable} ${plusJakarta.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          {children}
          <CookieConsentBanner />
        </ThemeProvider>
      </body>
    </html>
  );
}

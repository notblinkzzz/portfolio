import type { Metadata } from "next";
import { Archivo, Archivo_Black, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { IntroWater } from "@/components/IntroWater";
import { PageSweep } from "@/components/PageSweep";
import { PageTransition } from "@/components/PageTransition";
import { ScrollRevealController } from "@/components/ScrollRevealController";
import { SmoothScroll } from "@/components/SmoothScroll";
import { siteProfile } from "@/content/site";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const archivoBlack = Archivo_Black({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

// The header's plain grotesk (user decision, 2026-12-15): the same family as the display face.
const archivo = Archivo({
  weight: "500",
  subsets: ["latin"],
  variable: "--font-header",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  // Every browser tab reads just the name (user decision, 2026-12-13): the template has no %s, so a
  // page's own title never shows in its tab.
  title: {
    default: siteProfile.displayName,
    template: siteProfile.displayName,
  },
  description: `${siteProfile.title} based in ${siteProfile.location}. ${siteProfile.availability}`,
  applicationName: `${siteProfile.name} Portfolio`,
  authors: [{ name: siteProfile.name }],
  // Stops iOS from turning the footer's name and location into dotted-underlined map links.
  formatDetection: { telephone: false, address: false, email: false },
  openGraph: {
    type: "website",
    locale: "en_PH",
    title: `${siteProfile.displayName} · ${siteProfile.title}`,
    description: `${siteProfile.title} based in ${siteProfile.location}.`,
  },
  twitter: { card: "summary_large_image" },
};

const themeScript = `
  try {
    const saved = localStorage.getItem('johanne-portfolio-theme');
    document.documentElement.dataset.theme = saved === 'light' ? 'light' : 'dark';
  } catch (_) {
    document.documentElement.dataset.theme = 'dark';
  }
  // Remember how the visitor last moved focus. After a click or tap, browsers still draw the keyboard
  // focus ring as soon as any key is pressed (arrows in a viewer, Escape restoring focus to a thumbnail),
  // which read as a stray box. Only Tab switches the rings back on (see focus rules in globals.css).
  addEventListener('pointerdown', function () { document.documentElement.dataset.focusSource = 'pointer'; }, true);
  addEventListener('keydown', function (event) { if (event.key === 'Tab') document.documentElement.dataset.focusSource = 'keyboard'; }, true);
  // Home's water intro (IntroWater): once per visit, on Home, and never under reduced motion. Set before
  // the first paint so the hero never shows before the water covers it.
  try {
    if (location.pathname === '/' && !sessionStorage.getItem('jv-intro-seen') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.dataset.intro = 'play';
    }
    sessionStorage.setItem('jv-intro-seen', '1');
  } catch (_) {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const personSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: siteProfile.name,
    jobTitle: siteProfile.title,
    address: { "@type": "PostalAddress", addressLocality: siteProfile.location },
  };

  return (
    <html lang="en" data-theme="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }} />
      </head>
      <body className={`${archivoBlack.variable} ${archivo.variable} ${inter.variable}`}>
        {/* Rough letter edges for display type (desktop only; drawn once per word, see globals.css). */}
        <svg className="text-texture-filters" aria-hidden="true" focusable="false">
          <filter id="text-rough" x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" seed="17" result="edgeNoise" />
            <feDisplacementMap in="SourceGraphic" in2="edgeNoise" scale="1.8" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <div className="site-frame">
          <SiteHeader />
          <IntroWater />
          <ScrollRevealController />
          <SmoothScroll />
          <main id="main-content">
            <PageTransition>{children}</PageTransition>
          </main>
          <SiteFooter />
        </div>
        {/* The water that rises over the screen between pages. It rests off screen; only its
            view-transition snapshot ever shows (see "Page transition" in globals.css). */}
        <PageSweep />
        {/* Vercel Speed Insights: anonymous page-speed metrics (user request, 2026-12-07). */}
        <SpeedInsights />
        {/* Vercel Web Analytics: cookie-free visitor and page-view counts (user request, 2026-12-12). */}
        <Analytics />
      </body>
    </html>
  );
}

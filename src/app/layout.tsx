import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#0c0a09",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Cadence — interval lab & time ledger",
  description:
    "Build your own work/break interval combinations, run the timer, and see exactly where your hours went — per task, per day, per month.",
  applicationName: "Cadence",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Cadence",
    statusBarStyle: "black-translucent",
    startupImage: [],
  },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  formatDetection: { telephone: false },
};

/** applied before first paint so themes never flash */
const BOOTSTRAP = `try{var t=localStorage.getItem('cadence.theme')||'ember';var d=localStorage.getItem('cadence.density')||'cozy';var r=document.documentElement;r.dataset.theme=t;r.dataset.density=d;}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="ember" data-density="cozy" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOTSTRAP }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400;12..96,600;12..96,800&family=Instrument+Sans:wght@400;500;600;700&family=Martian+Mono:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "../providers/Auth";
import { PreferencesProvider } from "../lib/hooks/usePreferences";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { ToastContainer } from "../components/ToastContainer";
import { KeepStandaloneNavigation } from "../components/KeepStandaloneNavigation";
import { PWAInstallPrompt } from "../components/PWAInstallPrompt";
import { ServiceWorkerUpdate } from "../components/ServiceWorkerUpdate";
import { SafeAreaInsets } from "../components/SafeAreaInsets";
import { ThemeSync } from "../components/ThemeSync";
import { EmulatorBanner } from "../components/EmulatorBanner";
import Script from "next/script";
import { IOS_STARTUP_IMAGES } from "../lib/iosSplash";

// Self-hosted so Pi Docker builds do not need Google Fonts at build time.
const plexSans = localFont({
  src: [
    { path: "../fonts/IBMPlexSans-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/IBMPlexSans-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/IBMPlexSans-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/IBMPlexSans-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  preload: true,
  variable: "--font-sans",
  fallback: ["system-ui", "Segoe UI", "sans-serif"],
});

const plexMono = localFont({
  src: [
    { path: "../fonts/IBMPlexMono-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/IBMPlexMono-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/IBMPlexMono-700.woff2", weight: "700", style: "normal" },
  ],
  display: "swap",
  variable: "--font-mono",
  fallback: ["ui-monospace", "Menlo", "monospace"],
});

export const metadata: Metadata = {
  title: {
    default: "LiftLedger",
    template: "%s | LiftLedger",
  },
  description: "Personal training log.",
  manifest: "/manifest.json",
  robots: { index: false, follow: false },
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"),
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LiftLedger",
    startupImage: [...IOS_STARTUP_IMAGES],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#efe6d8" },
    { media: "(prefers-color-scheme: dark)", color: "#14110e" },
  ],
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${plexSans.className} ${plexSans.variable} ${plexMono.variable}`} suppressHydrationWarning>
        <Script id="ios-safe-area" strategy="beforeInteractive">
          {`(function(){try{var theme="system";try{var raw=localStorage.getItem("@liftledger:preferences");if(raw){var p=JSON.parse(raw);if(p&&p.theme)theme=p.theme;}}catch(e){}var dark=theme==="dark"||(theme==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(dark)document.documentElement.classList.add("dark");}catch(e){}})();`}
        </Script>
        <ErrorBoundary>
          <EmulatorBanner />
          <AuthProvider>
            <PreferencesProvider>
              <SafeAreaInsets />
              <ThemeSync />
              <KeepStandaloneNavigation />
              {children}
              <ToastContainer />
              <PWAInstallPrompt />
              <ServiceWorkerUpdate />
            </PreferencesProvider>
          </AuthProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}

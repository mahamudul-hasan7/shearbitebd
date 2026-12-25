import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MockAuthProvider } from "@/features/auth/mock-auth";
import { LanguageProvider } from "@/lib/i18n/language-context";
import { NotificationToastProvider } from "@/components/layout/real-notification-toast";
import { ActionSuccessModal } from "@/components/ui/action-success-modal";
import { PwaRegistrar } from "@/components/pwa/pwa-registrar";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ShareBite BD — স্মার্ট উদ্বৃত্ত খাদ্য সুরক্ষা নেটওয়ার্ক",
    template: "%s | ShareBite BD",
  },
  description: "Smart surplus food rescue and redistribution platform for Bangladesh.",
  applicationName: "ShareBite BD",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ShareBite BD",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#02271d",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="bn">
      <head>
        <link rel="preload" href="/fonts/hind-siliguri-ijwTs5juQtsyLLR5jN4cxBEoTI7ax9k0.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body className="antialiased">
        <MockAuthProvider>
          <LanguageProvider>
            <NotificationToastProvider>{children}</NotificationToastProvider>
            <ActionSuccessModal />
            <PwaRegistrar />
          </LanguageProvider>
        </MockAuthProvider>
      </body>
    </html>
  );
}

import "./globals.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Toaster from "@/components/Toaster";
import ClientInit from "@/components/ClientInit";


// Font files live in the repo so the server build needs no internet.
const inter = localFont({
  src: [{ path: "./fonts/Inter_400Regular.ttf", weight: "400", style: "normal" }, { path: "./fonts/Inter_500Medium.ttf", weight: "500", style: "normal" }, { path: "./fonts/Inter_600SemiBold.ttf", weight: "600", style: "normal" }, { path: "./fonts/Inter_700Bold.ttf", weight: "700", style: "normal" }],
  display: "swap", variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Sarthi HRMS",
  description: "SRJ HR Management System",
  // SARTHI icon pack (files in /public)
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = { themeColor: "#EC6B24" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen bg-background text-ink antialiased">
        <ClientInit />
        {children}
        <Toaster />
      </body>
    </html>
  );
}

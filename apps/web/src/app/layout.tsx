import "./globals.css";
import localFont from "next/font/local";
import Toaster from "@/components/Toaster";
import ClientInit from "@/components/ClientInit";

// Designed for low-vision readers. Falls back to system-ui while loading.
// Font files live in the repo so the server build needs no internet.
const atkinson = localFont({
  src: [{ path: "./fonts/AtkinsonHyperlegible_400Regular.ttf", weight: "400", style: "normal" }, { path: "./fonts/AtkinsonHyperlegible_700Bold.ttf", weight: "700", style: "normal" }],
  display: "swap", variable: "--font-atkinson",
});

export const metadata = {
  title: "Sarthi HRMS",
  description: "SRJ HR Management System",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={atkinson.variable}>
      <body className="min-h-screen bg-background text-ink antialiased">
        <ClientInit />
        {children}
        <Toaster />
      </body>
    </html>
  );
}

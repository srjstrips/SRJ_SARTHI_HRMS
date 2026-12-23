import "./globals.css";
import { Atkinson_Hyperlegible } from "next/font/google";
import Toaster from "@/components/Toaster";
import ClientInit from "@/components/ClientInit";

// Designed for low-vision readers. Falls back to system-ui while loading.
const atkinson = Atkinson_Hyperlegible({ subsets: ["latin"], weight: ["400", "700"], display: "swap", variable: "--font-atkinson" });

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

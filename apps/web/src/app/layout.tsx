import "./globals.css";
import localFont from "next/font/local";
import Toaster from "@/components/Toaster";
import ClientInit from "@/components/ClientInit";


// Font files live in the repo so the server build needs no internet.
const inter = localFont({
  src: [{ path: "./fonts/Inter_400Regular.ttf", weight: "400", style: "normal" }, { path: "./fonts/Inter_500Medium.ttf", weight: "500", style: "normal" }, { path: "./fonts/Inter_600SemiBold.ttf", weight: "600", style: "normal" }, { path: "./fonts/Inter_700Bold.ttf", weight: "700", style: "normal" }],
  display: "swap", variable: "--font-inter",
});

export const metadata = {
  title: "Sarthi HRMS",
  description: "SRJ HR Management System",
};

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

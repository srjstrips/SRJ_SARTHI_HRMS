import "./globals.css";
import Toaster from "@/components/Toaster";

export const metadata = {
  title: "Sarthi HRMS",
  description: "SRJ HR Management System",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background text-ink antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}

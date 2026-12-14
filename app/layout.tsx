import type { Metadata } from "next";
import "./globals.css";
import AfiliadoTracker from "@/components/AfiliadoTracker";

export const metadata: Metadata = {
  title: "FromMyHeart",
  description: "Páginas personalizadas feitas com amor. Surpreenda quem você ama.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <head>
        {/* Fontes do design: Playfair Display (serifada, romântica) + Inter (UI) */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&family=Inter:wght@400;500;600;700&family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Caveat:wght@500;700&family=Special+Elite&family=Abril+Fatface&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col">
        <AfiliadoTracker />
        {children}
      </body>
    </html>
  );
}

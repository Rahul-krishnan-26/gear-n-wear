import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "GEAR n WEAR — Everyday Essential",
  description:
    "Premium heavyweight t-shirts designed for Gen Z. Oversized, graphic, baby tees and more. Small-batch drops, free pan-India shipping over ₹1,999. Made in India.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#faf7f5] text-[#1a1414] antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chart Rewind — The UK chart music quiz",
  description:
    "Guess the top 20 UK chart hits from 1980 to 2026, or take a decade challenge featuring the top two songs from each year.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}

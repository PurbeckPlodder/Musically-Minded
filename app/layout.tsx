import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chart Rewind — The UK chart music quiz",
  description:
    "Play a 20-question UK chart quiz with songs that reached the weekly Top 10 in each year from 1980 to 2026.",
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

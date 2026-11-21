import type { Metadata } from "next";
import "./globals.css";

// Bare scaffold. Fonts (D-7: Fraunces + Inter via next/font) and the layout
// belong to the frontend owner. Note: next/font/google downloads fonts at
// build time, so the Docker build then needs internet access.
export const metadata: Metadata = {
  title: "JUNO",
  description: "Track the movies you watch, with your friends.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

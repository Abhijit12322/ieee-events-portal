import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IEEE Dibrugarh University — Events Management & Document Portal",
  description:
    "Record, format, audit, and export IEEE Dibrugarh University Student Branch & MTT-S events to Google Docs / Word.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}

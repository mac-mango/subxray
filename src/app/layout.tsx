import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SubXray — 100% Browser-Local Bank CSV Subscription & Price-Hike X-Ray",
  description:
    "Inspect bank and credit card CSV statements locally in your browser to uncover recurring subscriptions, silent price hikes, duplicate charges, and zombie fees with zero uploads.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-slate-200 selection:text-slate-900"
      >
        {children}
      </body>
    </html>
  );
}

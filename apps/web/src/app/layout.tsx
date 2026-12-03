import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "FixMyUI – AI website accessibility & performance auditor",
  description: "Audit any website for accessibility, performance and SEO, then get AI-generated code fixes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3" aria-label="Main">
            <Link href="/" className="text-lg font-bold text-brand-700">
              FixMyUI
            </Link>
            <div className="flex gap-4 text-sm">
              <Link href="/" className="hover:text-brand-600">
                New audit
              </Link>
              <Link href="/audits" className="hover:text-brand-600">
                Page history
              </Link>
              <Link href="/sites" className="hover:text-brand-600">
                Website audits
              </Link>
            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}

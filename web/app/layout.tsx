import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tell Meter", template: "%s | Tell Meter" },
  description: "How predictable was each NFL offense, and what gave its calls away?",
  robots: { index: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand">Tell Meter</Link>
          <nav aria-label="Main">
            <Link href="/">Games</Link>
            <Link href="/season">Season</Link>
            <Link href="/calculator">Calculator</Link>
            <Link href="/how-it-works">How it works</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>
          Play-by-play data from <a href="https://github.com/nflverse/nflverse-data">nflverse</a>, used under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The pass chances and tells are our own.
          Not affiliated with the NFL.
        </footer>
      </body>
    </html>
  );
}

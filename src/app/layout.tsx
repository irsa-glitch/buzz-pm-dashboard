import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Buzz project health",
  description: "Read-only project health dashboard for Buzz Interactive.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

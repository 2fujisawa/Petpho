import type { Metadata } from "next";
import { Poppins, Space_Mono } from "next/font/google";
import "./globals.css";

const sans = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-poppins" });
const mono = Space_Mono({ subsets: ["latin"], weight: "400", variable: "--font-space-mono" });

export const metadata: Metadata = {
  title: "Petpho Studio | Pet portraits",
  description: "Internal studio for turning pet photos into illustrated portraits.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}

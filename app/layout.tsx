import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const atkinson = localFont({
  src: "./fonts/atkinson-next.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
});

const literata = localFont({
  src: [
    { path: "./fonts/literata.woff2", style: "normal" },
    { path: "./fonts/literata-italic.woff2", style: "italic" },
  ],
  variable: "--font-literata",
  weight: "200 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Recupera",
  description: "Recupera tu dinero en un minuto: una foto de tu ticket y una línea de lo que pasó.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#F2F4F7",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-MX" className={`${atkinson.variable} ${literata.variable}`}>
      <body>{children}</body>
    </html>
  );
}

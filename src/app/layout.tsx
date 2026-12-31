import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";
import { Theme } from "@/components/theme";
const base = process.env.APP_URL || "https://contratozero-rj.netlify.app";
export const metadata: Metadata = {
  metadataBase: new URL(base),
  title: {
    default: "Retomio | Recupere oportunidades comerciais",
    template: "%s · Retomio",
  },
  description:
    "Recupere propostas esquecidas, acompanhe negociações e renove contratos antes que seus clientes desapareçam.",
  alternates: { canonical: "/" },
  applicationName: "Retomio",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/brand/retomio-symbol.svg", type: "image/svg+xml" },
    ],
    apple: "/brand/apple-icon.png",
  },
  openGraph: {
    title: "Retomio — Cada oportunidade merece uma segunda chance.",
    description:
      "Retome propostas, acompanhe negociações e antecipe renovações.",
    locale: "pt_BR",
    type: "website",
    images: [
      { url: "/brand/og.png", width: 1200, height: 630, alt: "Retomio" },
    ],
  },
  twitter: { card: "summary_large_image", images: ["/brand/og.png"] },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F9F8" },
    { media: "(prefers-color-scheme: dark)", color: "#103D39" },
  ],
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={GeistSans.variable} suppressHydrationWarning>
      <body>
        <Theme />
        <a className="skip" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}

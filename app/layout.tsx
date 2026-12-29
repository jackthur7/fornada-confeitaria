import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fornada — Minha cozinha",
  description: "Organizador de produção, pedidos, receitas e custos da Fornada.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="manifest" href="/site.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}

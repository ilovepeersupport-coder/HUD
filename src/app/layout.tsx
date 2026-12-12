import type { Metadata } from 'next';
import { JetBrains_Mono, Orbitron, Space_Grotesk } from 'next/font/google';
import './globals.css';

const orbitron = Orbitron({
  subsets: ['latin'],
  variable: '--font-orbitron',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'HUD // TabletRx Labs Command Center',
  description:
    'JARVIS-inspired engineering command center for Jeffrey Goldner — TabletRx Labs & Tabwyn EHR.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${orbitron.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable} dark`}
    >
      <body className="hud-backdrop text-[#dff6ff] antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
        <div className="hud-scanlines" aria-hidden="true" />
        <div className="hud-grain" aria-hidden="true" />
      </body>
    </html>
  );
}

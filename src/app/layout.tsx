import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const orbitron = localFont({
  src: '../../node_modules/@fontsource-variable/orbitron/files/orbitron-latin-wght-normal.woff2',
  variable: '--font-orbitron',
  weight: '400 900',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: '../../node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  variable: '--font-jetbrains-mono',
  weight: '100 800',
  display: 'swap',
});

const spaceGrotesk = localFont({
  src: '../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2',
  variable: '--font-space-grotesk',
  weight: '300 700',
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

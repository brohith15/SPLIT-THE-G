import { Hanken_Grotesk, Passion_One } from 'next/font/google';
import './globals.css';

const body = Hanken_Grotesk({ subsets: ['latin'], variable: '--font-body' });
const display = Passion_One({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-display' });

export const metadata = {
  title: 'Split the G',
  description: 'Count your pints, score your splits and see who is top of the group.',
  appleWebApp: { capable: true, title: 'Split the G', statusBarStyle: 'black' },
  robots: { index: false }
};

export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#17110f' };

export default function Layout({ children }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}

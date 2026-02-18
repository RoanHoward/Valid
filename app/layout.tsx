import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Valid — Ask anything. Get real answers.',
  description: 'A web of anonymous polls powered by real community input. No login. No profile. Just answers.',
  keywords: ['polls', 'anonymous', 'community', 'valid', 'advice'],
  openGraph: {
    title: 'Valid',
    description: 'Ask anything. Get real answers.',
    type: 'website',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800;900&family=DM+Sans:wght@300;400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#050508] text-slate-200 antialiased">
        {children}
      </body>
    </html>
  )
}

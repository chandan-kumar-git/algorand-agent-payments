import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/geologica/wght.css'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://algorand-agent-payments.vercel.app'),
  title: 'Agent Payments: four payments, all or none', description: 'Ask a question, and four small services answer it. Each is paid in test USDC on Algorand TestNet, in one group that goes through whole or not at all.',
  openGraph: { images: ['/og.jpg'], type: 'website' }, twitter: { card: 'summary_large_image' },
}
export const viewport: Viewport = { themeColor: '#e6e9ec' }
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><a className="skip" href="#q">Skip to the question</a>{children}</body></html> }

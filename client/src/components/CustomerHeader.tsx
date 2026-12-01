import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useTheme } from '../theme/ThemeProvider.tsx'
import NotificationCenter from './NotificationCenter.tsx'

export default function CustomerHeader({ action }: { action?: ReactNode }) {
  const { theme, toggleTheme } = useTheme()
  return (
    <header className="customer-header">
      <Link className="brand customer-brand" to="/" aria-label="QuickQuote home">
        <span className="brand-mark" aria-hidden="true"><span>q</span><i /></span>
        <span>quickquote<span className="brand-period">.</span></span>
      </Link>
      <nav className="customer-header-nav" aria-label="Customer navigation">
        <Link to="/">Home</Link>
        {action}
        <NotificationCenter />
        <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}>
          {theme === 'light' ? '☾' : '☼'}
        </button>
      </nav>
    </header>
  )
}

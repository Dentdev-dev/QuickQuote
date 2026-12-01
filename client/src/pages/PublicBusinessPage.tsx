import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { getPublicBusiness } from '../api/business.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'

export default function PublicBusinessPage() {
  const { slug = '' } = useParams()
  const businessQuery = useQuery({
    queryKey: ['business', 'public', slug],
    queryFn: () => getPublicBusiness(slug),
    enabled: Boolean(slug),
    retry: false,
  })
  const { theme, toggleTheme } = useTheme()

  if (businessQuery.isLoading) {
    return <main className="public-business-loading" role="status"><span className="loading-orbit" />Opening this business page…</main>
  }

  if (businessQuery.isError || !businessQuery.data) {
    return (
      <main className="public-business-loading public-business-error">
        <span className="public-error-mark">?</span>
        <p className="section-kicker">LINK NOT FOUND</p>
        <h1>This business page isn’t available.</h1>
        <p>Check the link and try again.</p>
        <Link className="button button-primary" to="/">Go to QuickQuote</Link>
      </main>
    )
  }

  const business = businessQuery.data
  const phoneLink = business.phone?.replace(/[^+\d]/g, '')

  return (
    <div className="public-business-page">
      <header className="public-business-header">
        <Link className="brand" to="/" aria-label="QuickQuote home"><span className="brand-mark" aria-hidden="true"><span>q</span><i /></span><span>quickquote<span className="brand-period">.</span></span></Link>
        <div className="public-header-actions"><span>BUSINESS PAGE</span><button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}>{theme === 'light' ? '☾' : '☼'}</button></div>
      </header>

      <main className="public-business-content">
        <div className="public-business-kicker"><span>✳</span> A QUICKQUOTE BUSINESS</div>
        <section className="public-profile-card" aria-labelledby="business-title">
          <div className="public-profile-art" aria-hidden="true"><span className="profile-art-ring ring-a" /><span className="profile-art-ring ring-b" /><span className="profile-art-mark">{business.name.charAt(0).toUpperCase()}</span></div>
          <div className="public-profile-copy">
            <span className="public-category">{business.category}</span>
            <h1 id="business-title">{business.name}</h1>
            <p className="public-location"><span>⌖</span> {business.city}</p>
            {business.description ? <p className="public-description">{business.description}</p> : <p className="public-description">Thoughtful service, made personal.</p>}
            {business.phone && phoneLink && <a className="button button-primary public-call-button" href={'tel:' + phoneLink}><span aria-hidden="true">☎</span> Call {business.name}</a>}
            {!business.phone && <p className="public-no-phone">This business hasn’t enabled public phone calls.</p>}
          </div>
        </section>

        <section className="public-customer-note" aria-label="Customer account information">
          <span className="customer-note-icon">⌁</span>
          <div><strong>Requests can start without an account.</strong><p>Sign in before sending to keep requests in your history and open estimates from this business here. Guest requests stay outside account history; guest estimates use the private link or QR code the business shares.</p><Link to={'/customer/sign-in?next=' + encodeURIComponent('/customer/requests')}>Sign in for your history ↗</Link></div>
        </section>
        <section className="public-next-step-note public-request-action">
          <div><span className="next-step-dot" /><p><strong>Ready to get started?</strong><br />Tell {business.name} what you need. You can send a request as a guest.</p></div>
          <Link className="button button-primary" to={'/b/' + slug + '/request'}>Request a quote <span aria-hidden="true">↗</span></Link>
        </section>
      </main>
      <footer className="public-business-footer"><Link to="/">Powered by <strong>quickquote<span>.</span></strong></Link><span>Clear steps. Better service.</span></footer>
    </div>
  )
}

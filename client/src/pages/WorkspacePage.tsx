import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router'
import { getCurrentOwner, currentOwnerQueryKey, logoutOwner } from '../api/auth.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'
import NotificationCenter from '../components/NotificationCenter.tsx'
import { getOwnerAnalytics } from '../api/ownerAnalytics.ts'

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="QuickQuote home">
      <span className="brand-mark" aria-hidden="true"><span>q</span><i /></span>
      <span>quickquote<span className="brand-period">.</span></span>
    </Link>
  )
}

export default function WorkspacePage() {
  const accountQuery = useQuery({ queryKey: currentOwnerQueryKey, queryFn: getCurrentOwner, retry: false })
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()
  const analyticsQuery = useQuery({ queryKey: ['owner', 'analytics'], queryFn: getOwnerAnalytics, retry: false })
  const account = accountQuery.data
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [qrError, setQrError] = useState('')
  const [copied, setCopied] = useState(false)
  const signOut = useMutation({
    mutationFn: logoutOwner,
    onSuccess: () => {
      queryClient.setQueryData(currentOwnerQueryKey, null)
      queryClient.removeQueries({ queryKey: currentOwnerQueryKey })
      navigate('/login', { replace: true })
    },
  })

  useEffect(() => {
    if (!account) return
    let active = true
    QRCode.toDataURL(account.businessUrl, {
      errorCorrectionLevel: 'H',
      width: 240,
      margin: 2,
      color: { dark: '#30285f', light: '#ffffff' },
    }).then((dataUrl) => {
      if (active) setQrDataUrl(dataUrl)
    }).catch(() => {
      if (active) setQrError('The QR code could not be created. You can still copy the business link.')
    })

    return () => { active = false }
  }, [account])

  async function copyBusinessLink() {
    if (!account) return
    try {
      await navigator.clipboard.writeText(account.businessUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
      setQrError('Clipboard access is unavailable. Select and copy the link instead.')
    }
  }

  if (accountQuery.isLoading) {
    return <main className="workspace-loading" role="status"><span className="loading-orbit" />Opening your workspace…</main>
  }

  if (accountQuery.data === null) return <Navigate to="/login" replace />

  if (accountQuery.isError || !account) {
    return (
      <main className="workspace-loading workspace-error">
        <span className="workspace-error-mark">!</span>
        <h1>We couldn’t open your workspace.</h1>
        <p>Check that the QuickQuote API is running, then try again.</p>
        <button className="button button-primary" type="button" onClick={() => void accountQuery.refetch()}>Try again</button>
      </main>
    )
  }

  return (
    <div className="business-workspace-page">
      <header className="workspace-header">
        <Brand />
        <div className="workspace-header-actions">
          <span className="workspace-owner-label"><span>{account.user.fullName.charAt(0).toUpperCase()}</span> {account.user.fullName}</span>
          <Link className="detail-link" to="/app/requests">Requests inbox ↗</Link>
          <NotificationCenter />
          <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}>{theme === 'light' ? '☾' : '☼'}</button>
          <button className="workspace-logout" type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>{signOut.isPending ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </header>

      <main className="workspace-welcome-page">
        <div className="workspace-welcome-heading">
          <p className="section-kicker">YOUR QUICKQUOTE WORKSPACE</p>
          <h1>Your business page is ready, {account.user.fullName.split(' ')[0]}.</h1>
          <p>Share your link anywhere customers find you. The QR code points to the same page.</p>
        </div>

        <section className="owner-analytics" aria-labelledby="owner-analytics-title">
          <div className="owner-analytics-heading">
            <div><p className="section-kicker">YOUR BUSINESS, AT A GLANCE</p><h2 id="owner-analytics-title">A clear view of the work.</h2><p>Monthly requests, finished jobs, and payments you’ve recorded.</p></div>
            <span className="analytics-live-label"><i /> LIVE WORKSPACE DATA</span>
          </div>
          {analyticsQuery.isLoading ? <div className="analytics-loading" role="status"><span className="loading-orbit" />Gathering your monthly activity…</div> : analyticsQuery.isError ? <div className="analytics-error" role="alert"><span>{(analyticsQuery.error as Error).message}</span><button className="button button-secondary" type="button" onClick={() => void analyticsQuery.refetch()}>Try again</button></div> : analyticsQuery.data && <>
            <div className="owner-analytics-metrics">
              <article className="owner-analytics-metric metric-requests"><span className="analytics-metric-icon">↗</span><span className="analytics-metric-label">Requests this month</span><strong>{analyticsQuery.data.currentMonth.requests}</strong><small>Received by your business page</small></article>
              <article className="owner-analytics-metric metric-completed"><span className="analytics-metric-icon">✓</span><span className="analytics-metric-label">Jobs completed</span><strong>{analyticsQuery.data.currentMonth.completedJobs}</strong><small>Finished this month</small></article>
              <article className="owner-analytics-metric metric-income"><span className="analytics-metric-icon">₦</span><span className="analytics-metric-label">Money received</span><strong>₦{Number(analyticsQuery.data.currentMonth.moneyReceived).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</strong><small>Payments recorded manually · QuickQuote does not process payments</small></article>
            </div>
            <div className="owner-analytics-lower">
              <section className="owner-chart-card" aria-label="Six-month requests and completed jobs chart">
                <div className="analytics-card-heading"><div><strong>Work over the last six months</strong><small>Requests received and jobs completed</small></div><span className="chart-legend"><i className="legend-request" /> Requests <i className="legend-job" /> Jobs</span></div>
                <div className="owner-chart-bars" role="img" aria-label={analyticsQuery.data.months.map((month) => `${new Date(`${month.month}-01T00:00:00`).toLocaleDateString('en-NG', { month: 'long' })}: ${month.requests} requests, ${month.completedJobs} jobs completed`).join('; ')}>
                  {analyticsQuery.data.months.map((month) => {
                    const max = Math.max(1, ...analyticsQuery.data!.months.flatMap((item) => [item.requests, item.completedJobs]))
                    return <div className="owner-chart-month" key={month.month} title={`${month.requests} requests · ${month.completedJobs} completed jobs`}><div className="owner-chart-column"><i className="bar-request" style={{ height: `${Math.max(month.requests ? 8 : 3, month.requests / max * 100)}%` }} /><i className="bar-job" style={{ height: `${Math.max(month.completedJobs ? 8 : 3, month.completedJobs / max * 100)}%` }} /></div><span>{new Date(`${month.month}-01T00:00:00`).toLocaleDateString('en-NG', { month: 'short' })}</span></div>
                  })}
                </div>
                <p className="owner-chart-footnote">Reports follow the Lagos calendar month. Only manually recorded payments count as money received.</p>
              </section>
              <section className="owner-recent-payments" aria-labelledby="recent-payments-title"><div className="analytics-card-heading"><div><strong id="recent-payments-title">Recent payments</strong><small>Your latest recorded receipts</small></div><Link to="/app/requests">View jobs ↗</Link></div>{analyticsQuery.data.recentPayments.length ? <ul>{analyticsQuery.data.recentPayments.map((payment) => <li key={payment.id}><span className="payment-avatar">₦</span><span className="payment-row-copy"><strong>{payment.request.serviceName}</strong><small>{payment.request.contactName} · {new Date(payment.receivedAt).toLocaleDateString('en-NG')}</small></span><strong className="payment-row-amount">₦{Number(payment.amount).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</strong></li>)}</ul> : <div className="no-payments-yet"><span>₦</span><p>No payments recorded yet.</p><small>Record a cash, transfer, or card payment after a customer accepts an estimate.</small><Link to="/app/requests">Open your requests ↗</Link></div>}</section>
            </div>
          </>}
        </section>

        <section className="share-workspace-card" aria-labelledby="share-title">
          <div className="share-copy-panel">
            <span className="ready-pill"><i /> YOUR PUBLIC PAGE IS READY</span>
            <h2 id="share-title">Give customers a clear way to reach you.</h2>
            <p>Your link and QR code lead to your business profile, where customers can call you or send a request.</p>

            <div className="business-link-label">YOUR BUSINESS LINK</div>
            <div className="business-link-field">
              <a href={account.businessUrl} target="_blank" rel="noreferrer">{account.businessUrl}</a>
              <button type="button" onClick={copyBusinessLink}>{copied ? 'Copied ✓' : 'Copy link'}</button>
            </div>

            <div className="share-inline-note"><span>⌁</span> QuickQuote works on its own. WhatsApp is an optional way to share this link.</div>
            {qrError && <p className="qr-error" role="status">{qrError}</p>}
          </div>

          <div className="qr-panel">
            <div className="qr-frame">
              {qrDataUrl ? <img src={qrDataUrl} alt={'QR code linking to ' + account.business.name + ' business page'} /> : <span className="qr-placeholder"><i /><i /><i /><i /></span>}
            </div>
            <strong>Scan to visit {account.business.name}</strong>
            <span>Print it or share it digitally.</span>
            {qrDataUrl ? <a className="qr-download" href={qrDataUrl} download={account.business.slug + '-quickquote-qr.png'}>Download QR code <span>↓</span></a> : <span className="qr-generating">Preparing your QR code…</span>}
          </div>
        </section>

        <div className="workspace-detail-grid">
          <section className="workspace-detail-card">
            <span className="detail-icon detail-icon-violet">⌂</span>
            <div><p className="section-kicker">BUSINESS PROFILE</p><h2>{account.business.name}</h2><p>{account.business.category} <span>·</span> {account.business.city}</p>
              {account.business.description && <p className="business-description">{account.business.description}</p>}
            </div>
            <Link className="detail-link" to={'/b/' + account.business.slug} aria-label="Preview your public business page">↗</Link>
          </section>
          <section className="workspace-detail-card phone-detail-card">
            <span className="detail-icon detail-icon-mint">☎</span>
            <div><p className="section-kicker">CUSTOMER CALLS</p><h2>{account.business.showPhone ? account.business.phone : 'Phone number hidden'}</h2><p>{account.business.showPhone ? 'Customers can tap to call this number.' : 'This number is private on your public page.'}</p></div>
            <span className={account.business.showPhone ? 'phone-visibility is-visible' : 'phone-visibility'}>{account.business.showPhone ? 'PUBLIC' : 'PRIVATE'}</span>
          </section>
        </div>

        <section className="workspace-next-step">
          <div><span className="next-step-number">YOUR NEXT STEP</span><h2>Keep requests moving.</h2><p>Open your inbox to review customer requests, prepare estimates, and follow jobs through completion.</p><Link className="button button-primary" to="/app/requests">Open request inbox ↗</Link></div>
          <span className="next-step-decoration" aria-hidden="true">↗</span>
        </section>
        <p className="workspace-account-note">Your business link is available now. You can update your profile and phone visibility as your workspace grows.</p>
      </main>
      <footer className="auth-footer"><span>QUICKQUOTE / FROM REQUEST TO JOB</span><span>Designed for clarity. Built to grow.</span></footer>
    </div>
  )
}

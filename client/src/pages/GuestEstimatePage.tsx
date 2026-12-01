import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import QRCode from 'qrcode'
import CustomerHeader from '../components/CustomerHeader.tsx'
import { getGuestEstimate } from '../api/customer.ts'
import type { CustomerEstimate } from '@quickquote/shared'
import { EstimateDocument } from './CustomerEstimatesPage.tsx'

export default function GuestEstimatePage() {
  const { token = '' } = useParams()
  const estimateQuery = useQuery({ queryKey: ['estimate', 'guest', token], queryFn: () => getGuestEstimate(token), enabled: Boolean(token), retry: false })
  const estimate = estimateQuery.data
  const estimateId = estimate?.id
  const [qrUrl, setQrUrl] = useState('')
  const estimateUrl = window.location.href

  useEffect(() => {
    if (!estimateId || !token) return
    QRCode.toDataURL(estimateUrl, { errorCorrectionLevel: 'H', width: 220, margin: 2, color: { dark: '#30285f', light: '#ffffff' } })
      .then(setQrUrl)
      .catch(() => setQrUrl(''))
  }, [estimateId, estimateUrl, token])

  if (estimateQuery.isLoading) return <main className="customer-loading" role="status"><span className="loading-orbit" />Opening your private estimate…</main>
  if (estimateQuery.isError || !estimate) return <div className="guest-estimate-page customer-motion-page"><CustomerHeader /><main className="guest-estimate-expired"><span className="estimate-expired-icon">⌁</span><p className="section-kicker">PRIVATE ESTIMATE</p><h1>This estimate link isn’t available.</h1><p>It may have expired, or the business may need to send you a fresh link.</p><Link to="/" className="button button-primary">Back to QuickQuote home</Link></main><footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link></footer></div>

  return (
    <div className="guest-estimate-page customer-motion-page">
      <CustomerHeader action={<Link to={'/customer/sign-in?next=' + encodeURIComponent('/customer/estimates')}>Sign in</Link>} />
      <main className="guest-estimate-layout">
        <div className="customer-estimate-heading"><p className="section-kicker">A PRIVATE ESTIMATE FOR YOU</p><h1>Good work starts with clarity.</h1><p>Review the breakdown and keep this private link for when you need it.</p></div>
        <div className="guest-estimate-content"><EstimateDocument estimate={estimate as CustomerEstimate} directLink="" guestToken={token} />
          <aside className="guest-estimate-share"><p className="section-kicker">KEEP THIS CLOSE</p><h2>Save the estimate link.</h2><p>This private QR code opens the estimate on any device. You can also keep this link in your messages.</p>{qrUrl ? <img src={qrUrl} alt="QR code for this private estimate" /> : <span className="estimate-qr-placeholder"><i /><i /><i /></span>}<a className="estimate-qr-download" href={qrUrl || undefined} download={(estimate as CustomerEstimate).reference + '-estimate-qr.png'} aria-disabled={!qrUrl}>Download QR code ↓</a><Link to={'/customer/sign-in?next=' + encodeURIComponent('/customer/estimates')} className="estimate-account-prompt">Have a customer account? Sign in to keep estimates together ↗</Link></aside>
        </div>
        <Link className="customer-back-home" to="/">← Return to QuickQuote home</Link>
      </main>
      <footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>Shared privately by {estimate.business.name}.</span></footer>
    </div>
  )
}

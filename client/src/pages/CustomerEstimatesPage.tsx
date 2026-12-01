import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useParams } from 'react-router'
import type { CustomerEstimate } from '@quickquote/shared'
import CustomerHeader from '../components/CustomerHeader.tsx'
import { customerAccountQueryKey, customerEstimatesQueryKey, getCurrentCustomer, getCustomerEstimates } from '../api/customer.ts'

function formatMoney(amount: string, currency: string) {
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency }).format(Number(amount)) }
  catch { return currency + ' ' + Number(amount).toLocaleString('en-NG') }
}

export function EstimateDocument({ estimate, directLink, guestToken }: { estimate: CustomerEstimate; directLink: string; guestToken?: string }) {
  const qc = useQueryClient()
  const decision = useMutation({ mutationFn: async (choice: 'ACCEPTED' | 'DECLINED') => { const endpoint = guestToken ? `/api/estimates/guest/${guestToken}/decision` : `/api/estimates/${estimate.id}/decision`; const r = await fetch(endpoint, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: choice }) }); const b = await r.json(); if (!r.ok) throw new Error(b.error?.message ?? 'Could not save your decision.'); return b }, onSuccess: () => { void qc.invalidateQueries({ queryKey: customerEstimatesQueryKey }); void qc.invalidateQueries({ queryKey: ['customer', 'requests'] }); void qc.invalidateQueries({ queryKey: ['estimate', 'guest'] }) } })
  return (
    <article className="estimate-document customer-success-enter">
      <div className="estimate-document-head"><div><span className="customer-kicker"><i /> ESTIMATE · {estimate.reference}</span><h2>{estimate.business.name}</h2><p>{estimate.business.category} · {estimate.business.city}</p></div><span className="estimate-status-pill">{estimate.status === 'SENT' ? 'Ready for you' : estimate.status.toLowerCase()}</span></div>
      <div className="estimate-request-context"><span>FOR YOUR REQUEST</span><strong>{estimate.request.serviceName}</strong><small>Request #{estimate.request.reference}</small></div>
      <div className="estimate-line-items">
        <div className="estimate-items-heading"><span>DESCRIPTION</span><span>QTY</span><span>AMOUNT</span></div>
        {estimate.items.map((item, index) => <div className="estimate-item-row" key={item.description + index}><span>{item.description}<small>{formatMoney(item.unitPrice, estimate.currency)} each</small></span><strong>{item.quantity}</strong><b>{formatMoney(item.amount, estimate.currency)}</b></div>)}
      </div>
      <div className="estimate-total-row"><span>Total estimate</span><strong>{formatMoney(estimate.total, estimate.currency)}</strong></div>
      {estimate.notes && <div className="estimate-note"><span>NOTE FROM THE BUSINESS</span><p>{estimate.notes}</p></div>}
      {estimate.status === 'SENT' && <div className="estimate-decision-actions"><p>When you’re ready, accept this estimate to let the business know to start the job.</p><button className="button button-primary" onClick={() => decision.mutate('ACCEPTED')} disabled={decision.isPending}>Accept estimate</button><button className="button button-secondary" onClick={() => decision.mutate('DECLINED')} disabled={decision.isPending}>Decline</button>{decision.error && <p role="alert">{decision.error.message}</p>}</div>}
      <div className="estimate-validity">Shared with you by {estimate.business.name}. This estimate link is available until {new Date(estimate.expiresAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}.</div>
      {directLink && <Link className="estimate-direct-link" to={directLink}>← Back to your estimates</Link>}
      <Link className="estimate-home-link" to="/">← Return to QuickQuote home</Link>
    </article>
  )
}

function EstimateCard({ estimate }: { estimate: CustomerEstimate }) {
  return (
    <Link className="estimate-list-card" to={'/customer/estimates/' + estimate.id}>
      <span className="estimate-card-icon">▤</span>
      <div><span>{estimate.business.name} · {estimate.reference}</span><h3>{estimate.request.serviceName}</h3><small>{new Date(estimate.expiresAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })} · {estimate.status === 'SENT' ? 'Ready for you' : estimate.status.toLowerCase()}</small></div>
      <strong>{formatMoney(estimate.total, estimate.currency)}</strong><i aria-hidden="true">↗</i>
    </Link>
  )
}

export default function CustomerEstimatesPage() {
  const { estimateId } = useParams()
  const accountQuery = useQuery({ queryKey: customerAccountQueryKey, queryFn: getCurrentCustomer, retry: false })
  const estimatesQuery = useQuery({ queryKey: customerEstimatesQueryKey, queryFn: getCustomerEstimates, enabled: Boolean(accountQuery.data), retry: false })
  if (accountQuery.isLoading) return <main className="customer-loading" role="status"><span className="loading-orbit" />Opening your estimates…</main>
  if (accountQuery.data === null && !accountQuery.isError) return <Navigate to={'/customer/sign-in?next=' + encodeURIComponent(estimateId ? '/customer/estimates/' + estimateId : '/customer/estimates')} replace />
  if (accountQuery.isError) return <main className="customer-loading"><CustomerHeader /><h1>We couldn’t open your account.</h1><Link to="/">Return home</Link></main>

  const estimates = estimatesQuery.data ?? []
  if (estimateId) {
    const estimate = estimates.find((item) => item.id === estimateId)
    if (estimatesQuery.isLoading) return <main className="customer-loading" role="status"><span className="loading-orbit" />Opening your estimate…</main>
    return <div className="customer-estimates-page customer-motion-page"><CustomerHeader action={<Link to="/customer/requests">My requests</Link>} /><main className="customer-estimate-detail"><div className="customer-estimate-heading"><p className="section-kicker">PREPARED FOR YOU</p><h1>A clearer view of what comes next.</h1><p>Review the details your business shared for this request.</p></div>{estimate ? <EstimateDocument estimate={estimate} directLink="/customer/estimates" /> : <div className="history-empty"><h2>This estimate isn’t in your account.</h2><p>It may have expired or been shared with another email address.</p><Link to="/customer/estimates" className="button button-secondary">Back to estimates</Link><Link to="/">Go to QuickQuote home</Link></div>}</main><footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>Clear details make confident decisions easier.</span></footer></div>
  }

  return (
    <div className="customer-estimates-page customer-motion-page">
      <CustomerHeader action={<Link to="/customer/requests">My requests</Link>} />
      <main className="customer-estimates-main">
        <div className="customer-history-heading"><div><p className="section-kicker">CUSTOMER ACCOUNT · ESTIMATES</p><h1>Every estimate, easy to find.</h1><p>Businesses can share estimates here when they match your account email.</p></div><Link to="/customer/requests" className="button button-secondary">My requests <span>↗</span></Link></div>
        {estimatesQuery.isError ? <div className="history-empty"><h2>We couldn’t load your estimates.</h2><button className="button button-secondary" onClick={() => void estimatesQuery.refetch()}>Try again</button></div> : estimatesQuery.isLoading ? <div className="history-loading"><span className="loading-orbit" />Finding your estimates…</div> : estimates.length ? <section className="estimate-list" aria-label="Your estimates">{estimates.map((estimate) => <EstimateCard key={estimate.id} estimate={estimate} />)}</section> : <section className="estimate-empty-card"><div className="estimate-empty-art" aria-hidden="true"><span>₦</span><i /><b /></div><p className="section-kicker">NOTHING TO DECIDE JUST YET</p><h2>Your estimates will land here.</h2><p>When a business prepares an estimate for one of your signed-in requests, you can open it right from your account. If you request as a guest, the business can instead share a private link or QR code.</p><Link className="button button-primary" to="/">Explore businesses <span>↗</span></Link></section>}
        <p className="customer-home-footnote"><Link to="/">← Back to the QuickQuote home page</Link></p>
      </main>
      <footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>Estimates are shared with you by the business.</span></footer>
    </div>
  )
}

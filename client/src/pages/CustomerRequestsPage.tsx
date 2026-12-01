import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router'
import type { CustomerRequestRecord } from '@quickquote/shared'
import CustomerHeader from '../components/CustomerHeader.tsx'
import { customerAccountQueryKey, customerRequestsQueryKey, getCurrentCustomer, getCustomerRequests, logoutCustomer } from '../api/customer.ts'

const requestFilters = [
  { id: 'ALL', label: 'Everything' },
  { id: 'NEW', label: 'New' },
  { id: 'REVIEWING', label: 'Being reviewed' },
  { id: 'ESTIMATE_SENT', label: 'Estimate sent' },
  { id: 'ACCEPTED', label: 'Accepted' },
  { id: 'EXPIRED', label: 'Archived' },
] as const

const statusLabels: Record<CustomerRequestRecord['status'], string> = {
  NEW: 'Sent',
  REVIEWING: 'Being reviewed',
  ESTIMATE_SENT: 'Estimate ready',
  ACCEPTED: 'Accepted',
  DECLINED: 'Closed',
  COMPLETED: 'Completed',
  EXPIRED: 'Archived',
}

function ReviewForm({ requestId }: { requestId: string }) {
  const [rating, setRating] = useState(5)
  const [body, setBody] = useState('')
  const mutation = useMutation({ mutationFn: async () => { const r = await fetch(`/api/requests/${requestId}/review`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating, body }) }); const b = await r.json(); if (!r.ok) throw new Error(b.error?.message ?? 'Could not save review.'); return b }, onSuccess: () => window.location.reload() })
  return <form className="request-review-form" onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}><label>Rate the completed job <select value={rating} onChange={(e) => setRating(Number(e.target.value))}><option value={5}>★★★★★ · Excellent</option><option value={4}>★★★★ · Good</option><option value={3}>★★★ · Okay</option><option value={2}>★★ · Poor</option><option value={1}>★ · Very poor</option></select></label><input aria-label="Optional review" placeholder="Add a note if you’d like (optional)" value={body} onChange={(e) => setBody(e.target.value)} /><button className="button button-secondary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving…' : 'Leave a review'}</button>{mutation.error && <small role="alert">{mutation.error.message}</small>}</form>
}

function ComplaintForm({ requestId }: { requestId: string }) {
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('SERVICE_ISSUE')
  const mutation = useMutation({ mutationFn: async () => { const r = await fetch(`/api/requests/${requestId}/complaints`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category, description }) }); const b = await r.json(); if (!r.ok) throw new Error(b.error?.message ?? 'Could not submit complaint.'); return b }, onSuccess: () => { setOpen(false); setDescription('') } })
  return <div className="request-complaint"><button type="button" className="row-estimate-link" onClick={() => setOpen((value) => !value)}>{open ? 'Close report' : 'Report a concern'}</button>{open && <form onSubmit={(e) => { e.preventDefault(); mutation.mutate() }}><select value={category} onChange={(e) => setCategory(e.target.value)}><option value="SERVICE_ISSUE">Service issue</option><option value="SUSPECTED_FRAUD">Suspected fraud</option><option value="PAYMENT_DISPUTE">Payment dispute</option><option value="SAFETY_CONCERN">Safety concern</option><option value="OTHER">Other</option></select><textarea minLength={20} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell us what happened (at least 20 characters)." /><button className="button button-secondary" disabled={mutation.isPending}>Send to QuickQuote review</button>{mutation.error && <small role="alert">{mutation.error.message}</small>}</form>}</div>
}

export default function CustomerRequestsPage() {
  const [filter, setFilter] = useState<(typeof requestFilters)[number]['id']>('ALL')
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const accountQuery = useQuery({ queryKey: customerAccountQueryKey, queryFn: getCurrentCustomer, retry: false })
  const account = accountQuery.data
  const requestsQuery = useQuery({ queryKey: customerRequestsQueryKey, queryFn: getCustomerRequests, enabled: Boolean(account), retry: false })
  const signOut = useMutation({
    mutationFn: logoutCustomer,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['customer'] })
      navigate('/', { replace: true })
    },
  })

  if (accountQuery.isLoading) return <main className="customer-loading" role="status"><span className="loading-orbit" />Opening your request history…</main>
  if (account === null && !accountQuery.isError) return <Navigate to="/customer/sign-in?next=%2Fcustomer%2Frequests" replace />
  if (accountQuery.isError) return <main className="customer-loading"><CustomerHeader /><h1>We couldn’t open your account.</h1><p>Check your connection and try again.</p><button className="button button-primary" onClick={() => void accountQuery.refetch()}>Try again</button></main>

  const requests = requestsQuery.data ?? []
  const visibleRequests = filter === 'ALL' ? requests : requests.filter((request) => request.status === filter)
  const openCount = requests.filter((request) => !['COMPLETED', 'DECLINED'].includes(request.status)).length

  return (
    <div className="customer-history-page customer-motion-page">
      <CustomerHeader action={<><Link to="/customer/estimates">My estimates</Link><button className="customer-signout" type="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>{signOut.isPending ? 'Signing out…' : 'Sign out'}</button></>} />
      <main className="customer-history-main">
        <div className="customer-history-heading">
          <div><p className="section-kicker">YOUR CUSTOMER ACCOUNT</p><h1>Hi {account!.fullName.split(' ')[0]}, here’s your activity.</h1><p>Requests and estimates from the businesses you’ve contacted, all together.</p></div>
          <Link className="button button-primary" to="/">Find a business <span aria-hidden="true">↗</span></Link>
        </div>
        <section className="customer-summary-cards" aria-label="Activity summary">
          <article><span className="summary-icon summary-icon-violet">⌁</span><small>Requests sent</small><strong>{requests.length.toString().padStart(2, '0')}</strong><span>Your request history</span></article>
          <article><span className="summary-icon summary-icon-amber">▤</span><small>Estimates received</small><strong>{requests.filter((request) => request.estimate).length.toString().padStart(2, '0')}</strong><span>Ready when you are</span></article>
          <article><span className="summary-icon summary-icon-mint">↗</span><small>Still moving</small><strong>{openCount.toString().padStart(2, '0')}</strong><span>Not closed yet</span></article>
        </section>
        <section className="customer-history-panel" aria-labelledby="history-title">
          <div className="customer-history-panel-top"><div><span className="section-kicker">KEEPING THINGS IN VIEW</span><h2 id="history-title">Your requests</h2></div><div className="history-header-links"><Link to="/customer/estimates">See estimates <span>↗</span></Link><Link to="/">Home <span>⌂</span></Link></div></div>
          <div className="history-filter-list" role="group" aria-label="Filter requests by status">
            {requestFilters.map((option) => <button key={option.id} type="button" className={filter === option.id ? 'history-filter is-active' : 'history-filter'} onClick={() => setFilter(option.id)} aria-pressed={filter === option.id}>{option.label}<span>{option.id === 'ALL' ? requests.length : requests.filter((request) => request.status === option.id).length}</span></button>)}
          </div>
          {requestsQuery.isLoading ? <div className="history-loading"><span className="loading-orbit" />Loading your requests…</div> : requestsQuery.isError ? <div className="history-empty"><p>We couldn’t load this activity right now.</p><button className="button button-secondary" onClick={() => void requestsQuery.refetch()}>Try again</button></div> : visibleRequests.length === 0 ? <div className="history-empty"><span className="history-empty-art" aria-hidden="true">✳</span><h3>{requests.length ? 'Nothing in this view yet.' : 'Your next conversation starts here.'}</h3><p>{requests.length ? 'Choose a different status above to see another request.' : 'Open a business page and send a request as a guest or while signed in. Signed-in activity stays here.'}</p><Link to="/" className="button button-primary">Explore QuickQuote <span>↗</span></Link></div> : <div className="customer-request-list">
            {visibleRequests.map((request) => <article className="customer-request-row" key={request.id}>
              <span className={'request-status-dot status-' + request.status.toLowerCase()} />
              <div className="customer-request-row-main"><div className="customer-request-row-top"><span>{request.business.category}</span><span>#{request.reference}</span></div><h3>{request.serviceName}</h3><p><Link to={'/b/' + request.business.slug}>{request.business.name}</Link><span>·</span>{new Date(request.createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}</p>{['NEW', 'ESTIMATE_SENT'].includes(request.status) && <small className="request-expiry-hint">This {request.status === 'NEW' ? 'request' : 'estimate'} is kept for 30 days. We’ll send a reminder before it’s archived.</small>}</div>
              <div className="customer-request-row-status"><span className={'request-status-pill status-' + request.status.toLowerCase()}>{statusLabels[request.status]}</span>{request.estimate && <Link to={'/customer/estimates/' + request.estimate.id} className="row-estimate-link">Open estimate · ₦{Number(request.estimate.total).toLocaleString('en-NG')} ↗</Link>}{request.status === 'COMPLETED' && !request.review && <ReviewForm requestId={request.id} />}{request.review && <span>Rated {request.review.rating} / 5</span>}<ComplaintForm requestId={request.id} /></div>
              <span className="request-row-arrow" aria-hidden="true">↗</span>
            </article>)}
          </div>}
        </section>
        <p className="customer-history-privacy"><span>⌑</span> Only requests sent while signed in appear in this history. Guest requests stay guest-only. <Link to="/">Return to Home</Link></p>
      </main>
      <footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>One calm place for the things you’ve asked for.</span></footer>
    </div>
  )
}

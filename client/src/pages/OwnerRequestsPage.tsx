import { useState } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import CustomerHeader from '../components/CustomerHeader.tsx'

type PaymentRow = { id: string; amount: string; currency: string; method: string; note: string; receivedAt: string }
type RequestRow = {
  id: string; reference: string; contactName: string; email: string; phone: string; serviceName: string; details: string
  locationAddress: string | null; status: string; createdAt: string; expiresAt: string | null; customerAccount: boolean
  estimate: { reference: string; total: string; status: string; expiresAt: string } | null; payments: PaymentRow[]
}

const getRequests = async (view: string): Promise<RequestRow[]> => {
  const response = await fetch('/api/owner/requests?view=' + view, { credentials: 'include' })
  if (!response.ok) throw new Error('Sign in to view business requests.')
  return (await response.json()).data as RequestRow[]
}

export default function OwnerRequestsPage() {
  const [view, setView] = useState('active')
  const [selected, setSelected] = useState<RequestRow | null>(null)
  const [paymentFor, setPaymentFor] = useState<RequestRow | null>(null)
  const [items, setItems] = useState([{ description: '', quantity: 1, unitPrice: 0 }])
  const [notes, setNotes] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER')
  const [paymentNote, setPaymentNote] = useState('')
  const qc = useQueryClient()
  const query = useQuery({ queryKey: ['owner', 'requests', view], queryFn: () => getRequests(view) })

  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await fetch(`/api/owner/requests/${id}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
      if (!response.ok) throw new Error('Could not update the request.')
      return response.json()
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner', 'requests'] }),
  })
  const estimate = useMutation({
    mutationFn: async () => {
      if (!selected) return
      const response = await fetch(`/api/owner/requests/${selected.id}/estimates`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items, notes }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message ?? 'Could not create estimate.')
      setShareUrl(body.data.customerEstimateUrl ?? '')
      return body.data
    },
    onSuccess: () => {
      setSelected(null)
      setItems([{ description: '', quantity: 1, unitPrice: 0 }])
      void qc.invalidateQueries({ queryKey: ['owner', 'requests'] })
    },
  })
  const payment = useMutation({
    mutationFn: async () => {
      if (!paymentFor) return
      const response = await fetch(`/api/owner/requests/${paymentFor.id}/payments`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: Number(paymentAmount), method: paymentMethod, note: paymentNote }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error?.message ?? 'Could not record this payment.')
      return body.data
    },
    onSuccess: () => {
      setPaymentFor(null)
      setPaymentAmount('')
      setPaymentNote('')
      void qc.invalidateQueries({ queryKey: ['owner'] })
    },
  })

  return (
    <div className="customer-history-page customer-motion-page">
      <CustomerHeader action={<><Link to="/app">Workspace</Link><Link to="/">Home</Link></>} />
      <main className="customer-history-main">
        <div className="customer-history-heading">
          <div><p className="section-kicker">BUSINESS WORKFLOW</p><h1>Your customer requests</h1><p>Review new work, prepare clear estimates, and keep jobs moving.</p></div>
          <div className="history-filter-list"><button className={view === 'active' ? 'history-filter is-active' : 'history-filter'} onClick={() => setView('active')}>Active</button><button className={view === 'archived' ? 'history-filter is-active' : 'history-filter'} onClick={() => setView('archived')}>Archive</button></div>
        </div>
        {shareUrl && <p className="request-success-account">Private estimate link: <a href={shareUrl}>{shareUrl}</a></p>}
        {query.isError && <p className="customer-form-alert">{(query.error as Error).message} <Link to="/login">Owner sign in</Link></p>}
        {query.isLoading ? <div className="history-loading">Loading requests…</div> : (
          <section className="customer-request-list">
            {(query.data ?? []).map((request) => {
              const collected = request.payments.reduce((sum, item) => sum + Number(item.amount), 0)
              return (
                <article className="customer-request-row" key={request.id}>
                  <div className="customer-request-row-main">
                    <div className="customer-request-row-top"><span>#{request.reference}</span><span>{request.status}</span></div>
                    <h3>{request.serviceName} · {request.contactName}</h3>
                    <p>{request.email} · {request.phone}{request.locationAddress ? ` · ${request.locationAddress}` : ''}</p>
                    <p>{request.details}</p>
                    <small>{request.expiresAt && request.status === 'NEW' ? `Respond by ${new Date(request.expiresAt).toLocaleDateString('en-NG')} · 30-day response window` : request.estimate ? `Estimate ${request.estimate.reference} · ₦${Number(request.estimate.total).toLocaleString('en-NG')} · ${request.estimate.status}` : ' '}</small>
                    {request.payments.length > 0 && <p className="request-payment-summary">Payments recorded: ₦{collected.toLocaleString('en-NG', { maximumFractionDigits: 2 })} · {request.payments.length} receipt{request.payments.length === 1 ? '' : 's'}</p>}
                  </div>
                  <div className="customer-request-row-status">
                    {request.status === 'NEW' && <button className="button button-secondary" onClick={() => update.mutate({ id: request.id, status: 'REVIEWING' })}>Start review</button>}
                    {['REVIEWING', 'DECLINED', 'ESTIMATE_SENT'].includes(request.status) && <button className="button button-primary" onClick={() => { setSelected(request); setShareUrl('') }}>Prepare estimate</button>}
                    {request.status === 'ACCEPTED' && <button className="button button-primary" onClick={() => update.mutate({ id: request.id, status: 'COMPLETED' })}>Mark job complete</button>}
                    {['ACCEPTED', 'COMPLETED'].includes(request.status) && <button className="button button-secondary" onClick={() => { setPaymentFor(request); setPaymentAmount(''); setPaymentNote(''); payment.reset() }}>＋ Record payment</button>}
                  </div>
                </article>
              )
            })}
            {!query.isLoading && (query.data?.length ?? 0) === 0 && <div className="history-empty-state"><span>✳</span><h2>{view === 'archived' ? 'Nothing in the archive yet.' : 'Your next request will show up here.'}</h2><p>Share your business link or QR code so customers can tell you what they need.</p><Link className="button button-primary" to="/app">View business link</Link></div>}
          </section>
        )}

        {selected && <div className="customer-request-card" role="dialog" aria-modal="true" aria-labelledby="estimate-dialog-title"><p className="section-kicker">NEW ESTIMATE · {selected.reference}</p><h2 id="estimate-dialog-title">Price the work</h2>{items.map((item, index) => <div className="customer-field-row" key={index}><input aria-label="Description" placeholder="Work or material" value={item.description} onChange={(event) => setItems((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, description: event.target.value } : line))} /><input aria-label="Quantity" type="number" min="1" value={item.quantity} onChange={(event) => setItems((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, quantity: Number(event.target.value) } : line))} /><input aria-label="Unit price" type="number" min="0" value={item.unitPrice} onChange={(event) => setItems((current) => current.map((line, lineIndex) => lineIndex === index ? { ...line, unitPrice: Number(event.target.value) } : line))} /></div>)}<button className="button button-secondary" onClick={() => setItems((current) => [...current, { description: '', quantity: 1, unitPrice: 0 }])}>Add line item</button><label className="customer-field"><span>Note for the customer</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label><p className="customer-privacy-note">Estimates stay available for 30 days. We’ll remind both sides before the link expires.</p>{estimate.error && <p role="alert">{estimate.error.message}</p>}<button className="button button-primary" disabled={estimate.isPending} onClick={() => estimate.mutate()}>{estimate.isPending ? 'Sharing…' : 'Create estimate'}</button><button className="button button-secondary" onClick={() => setSelected(null)}>Cancel</button></div>}

        {paymentFor && <div className="customer-request-card payment-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-dialog-title"><p className="section-kicker">PAYMENT RECEIVED · {paymentFor.reference}</p><h2 id="payment-dialog-title">Record money received</h2><p>For {paymentFor.serviceName} · {paymentFor.contactName}. This records an offline payment; QuickQuote does not take or process payment.</p><label className="customer-field"><span>Amount received (₦)</span><input inputMode="decimal" type="number" min="0.01" step="0.01" required value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="e.g. 25000" /></label><label className="customer-field"><span>Payment method</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="CARD">Card paid directly to your business</option><option value="OTHER">Other</option></select></label><label className="customer-field"><span>Optional note</span><input maxLength={500} value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} placeholder="For example, deposit or final balance" /></label>{payment.error && <p className="customer-form-alert" role="alert">{payment.error.message}</p>}<button className="button button-primary" disabled={payment.isPending || Number(paymentAmount) <= 0} onClick={() => payment.mutate()}>{payment.isPending ? 'Recording…' : 'Record receipt'}</button><button className="button button-secondary" onClick={() => { setPaymentFor(null); payment.reset() }}>Cancel</button></div>}

        <p className="customer-history-privacy"><Link to="/">Return to QuickQuote home</Link></p>
      </main>
    </div>
  )
}

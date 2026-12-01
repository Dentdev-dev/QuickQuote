import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { customerRequestSchema, type CustomerRequestInput } from '@quickquote/shared'
import CustomerHeader from '../components/CustomerHeader.tsx'
import { getPublicBusiness } from '../api/business.ts'
import {
  createCustomerRequest,
  customerAccountQueryKey,
  customerRequestsQueryKey,
  getCurrentCustomer,
} from '../api/customer.ts'

type RequestFields = { contactName: string; email: string; phone: string; serviceName: string; details: string; locationAddress: string; preferredDate: string }

const emptyFields: RequestFields = { contactName: '', email: '', phone: '', serviceName: '', details: '', locationAddress: '', preferredDate: '' }

export default function CustomerRequestPage() {
  const { slug = '' } = useParams()
  const [fields, setFields] = useState(emptyFields)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState<{ id: string; reference: string; businessName: string; createdAt: string; guestRequestUrl: string | null } | null>(null)
  const [copied, setCopied] = useState(false)
  const queryClient = useQueryClient()
  const businessQuery = useQuery({ queryKey: ['business', 'public', slug], queryFn: () => getPublicBusiness(slug), enabled: Boolean(slug), retry: false })
  const accountQuery = useQuery({ queryKey: customerAccountQueryKey, queryFn: getCurrentCustomer, retry: false })
  const account = accountQuery.data

  const requestMutation = useMutation({
    mutationFn: (input: CustomerRequestInput) => createCustomerRequest(slug, input),
    onSuccess: (result) => {
      setSubmitted(result)
      if (account) void queryClient.invalidateQueries({ queryKey: customerRequestsQueryKey })
    },
  })

  function updateField(field: keyof RequestFields, value: string) {
    setFields((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const requestFields = {
      ...fields,
      contactName: account?.fullName ?? fields.contactName,
      email: account?.email ?? fields.email,
    }
    const parsed = customerRequestSchema.safeParse(requestFields)
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) nextErrors[String(issue.path[0] ?? 'form')] = issue.message
      setErrors(nextErrors)
      return
    }
    setErrors({})
    requestMutation.mutate(parsed.data)
  }

  async function copyReference() {
    if (!submitted) return
    try {
      await navigator.clipboard.writeText(submitted.reference)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1700)
    } catch {
      setCopied(false)
    }
  }

  if (businessQuery.isLoading || accountQuery.isLoading) {
    return <main className="customer-loading customer-motion-page" role="status"><span className="loading-orbit" />Preparing your request…</main>
  }

  if (!businessQuery.data || businessQuery.isError) {
    return <main className="customer-loading customer-motion-page"><CustomerHeader /><h1>This business link is not available.</h1><Link className="button button-primary" to="/">Return home</Link></main>
  }

  const business = businessQuery.data

  return (
    <div className="customer-request-page customer-motion-page">
      <CustomerHeader action={account
        ? <Link to="/customer/requests">My activity</Link>
        : <><Link to={'/customer/sign-in?next=' + encodeURIComponent('/b/' + slug + '/request')}>Sign in</Link><Link to={'/customer/sign-up?next=' + encodeURIComponent('/b/' + slug + '/request')}>Create account</Link></>} />
      <main className="customer-request-layout">
        <aside className="customer-request-story">
          <Link className="customer-business-back" to={'/b/' + slug}>← {business.name}</Link>
          <span className="customer-kicker"><i /> A GOOD FIRST STEP</span>
          <h1>Tell {business.name} what you have in mind.</h1>
          <p>Share a few details. The business can review your request and follow up with a clear estimate.</p>
          <div className="request-steps-art" aria-label="Request, review, estimate">
            <span className="request-art-line" />
            <div><i>01</i><b>Request</b><small>Your details</small></div>
            <div><i>02</i><b>Review</b><small>Business reply</small></div>
            <div><i>03</i><b>Estimate</b><small>Clear pricing</small></div>
          </div>
          <div className="customer-request-story-foot"><span>✳</span> No account required to send a request.</div>
        </aside>

        {!submitted ? <section className="customer-request-card" aria-labelledby="request-title">
          <div className="request-card-topline"><span>REQUEST FOR {business.name.toUpperCase()}</span><span>QUICKQUOTE · 01</span></div>
          <div className="request-progress"><i /><b /></div>
          <p className="section-kicker">LET’S GET THE DETAILS RIGHT</p>
          <h2 id="request-title">What do you need help with?</h2>
          <p className="customer-form-intro">The more you share, the easier it is for {business.name} to understand your request.</p>
          {requestMutation.error && <div className="customer-form-alert" role="alert">{requestMutation.error.message}</div>}
          <form className="customer-form request-form" onSubmit={submit} noValidate>
            <label className="customer-field">
              <span>Service or project</span>
              <input value={fields.serviceName} onChange={(event) => updateField('serviceName', event.target.value)} placeholder="e.g. Weekend event catering" aria-invalid={Boolean(errors.serviceName)} />
              {errors.serviceName && <small role="alert">{errors.serviceName}</small>}
            </label>
            <label className="customer-field">
              <span>What should the business know?</span>
              <textarea rows={4} value={fields.details} onChange={(event) => updateField('details', event.target.value)} placeholder="Describe the work, quantity, size, location, or anything helpful…" aria-invalid={Boolean(errors.details)} />
              {errors.details && <small role="alert">{errors.details}</small>}
            </label>
            <label className="customer-field">
              <span>Job address or area <em>Optional</em></span>
              <input autoComplete="street-address" value={fields.locationAddress} onChange={(event) => updateField('locationAddress', event.target.value)} placeholder="Area, street, or landmark" />
              <small>Share a location if it helps the business understand the work.</small>
            </label>
            <label className="customer-field">
              <span>When do you need it? <em>Optional</em></span>
              <input type="date" min={new Date().toISOString().slice(0, 10)} value={fields.preferredDate} onChange={(event) => updateField('preferredDate', event.target.value)} />
            </label>
            <div className="customer-contact-divider"><span>How can they reach you?</span><i /></div>
            {account ? <div className="customer-signed-in-contact"><span className="customer-avatar-small">{account.fullName.charAt(0).toUpperCase()}</span><div><strong>{account.fullName}</strong><small>{account.email} · Signed in</small></div><Link to="/customer/requests">My history</Link></div> : <>
              <label className="customer-field"><span>Your name</span><input autoComplete="name" value={fields.contactName} onChange={(event) => updateField('contactName', event.target.value)} placeholder="Your full name" aria-invalid={Boolean(errors.contactName)} />{errors.contactName && <small role="alert">{errors.contactName}</small>}</label>
              <div className="customer-field-row">
                <label className="customer-field"><span>Email address</span><input type="email" autoComplete="email" value={fields.email} onChange={(event) => updateField('email', event.target.value)} placeholder="you@example.com" aria-invalid={Boolean(errors.email)} />{errors.email && <small role="alert">{errors.email}</small>}</label>
                <label className="customer-field"><span>Phone number</span><input type="tel" autoComplete="tel" value={fields.phone} onChange={(event) => updateField('phone', event.target.value)} placeholder="+234…" aria-invalid={Boolean(errors.phone)} />{errors.phone && <small role="alert">{errors.phone}</small>}</label>
              </div>
            </>}
            {account && <label className="customer-field"><span>Phone number</span><input type="tel" autoComplete="tel" value={fields.phone} onChange={(event) => updateField('phone', event.target.value)} placeholder="+234…" aria-invalid={Boolean(errors.phone)} />{errors.phone && <small role="alert">{errors.phone}</small>}</label>}
            <p className="customer-privacy-note">{account
              ? 'This request will be saved to your account so you can check its progress and any estimate sent by the business.'
            : 'Create or sign in before sending if you want this request saved to your history. Guest requests stay outside account history; guest estimates can still be opened through the private link or QR code the business shares.'}</p>
            <button className="button button-primary customer-submit" type="submit" disabled={requestMutation.isPending}>
              {requestMutation.isPending ? 'Sending your request…' : 'Send request to ' + business.name} <span aria-hidden="true">↗</span>
            </button>
          </form>
          <p className="customer-home-footnote"><Link to="/">← Back to QuickQuote home</Link><span>Your details go only to this business.</span></p>
        </section> : <section className="request-success-card customer-success-enter" aria-live="polite">
          <div className="request-success-mark">✓</div>
          <p className="section-kicker">REQUEST SENT · {submitted.reference}</p>
          <h2>You’ve made a great start.</h2>
          <p>Your request is with {submitted.businessName}. Keep this reference in case you need it.</p>
          <button className="request-reference-chip" type="button" onClick={() => void copyReference()}><span>{submitted.reference}</span><i>{copied ? 'Copied ✓' : 'Copy reference'}</i></button>
          {!account && submitted.guestRequestUrl && <div className="request-success-account"><strong>Your private request link</strong><p>This link follows this request only. An account is needed to keep a full request history.</p><a href={submitted.guestRequestUrl}>Open private request status ↗</a></div>}
          {account ? <Link className="button button-primary customer-submit" to="/customer/requests">Follow this request in your account ↗</Link> : <div className="request-success-account"><strong>This request was sent as a guest.</strong><p>Guest requests don’t appear in account history. If the business sends an estimate, you can open it with the private link or QR code they share. An account keeps future signed-in requests together.</p><Link to={'/customer/sign-up?next=' + encodeURIComponent('/customer/requests')}>Create a customer account ↗</Link></div>}
          <Link className="customer-back-home" to={'/b/' + slug}>Back to {business.name}</Link>
          <Link className="customer-back-home" to="/">← Back to the QuickQuote home page</Link>
        </section>}
      </main>
      <footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>Thoughtful work starts with a clear conversation.</span></footer>
    </div>
  )
}

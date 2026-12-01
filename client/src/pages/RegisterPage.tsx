import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import {
  ownerRegistrationSchema,
  type OwnerRegistration,
  type OwnerRegistrationInput,
} from '@quickquote/shared'
import { ApiError, currentOwnerQueryKey, registerOwner } from '../api/auth.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'

const categories = [
  'Beauty & wellness',
  'Catering & food',
  'Events',
  'Fashion & tailoring',
  'Home & repairs',
  'Professional services',
  'Other',
]

function AuthLogo() {
  return (
    <a className="brand auth-brand" href="/" aria-label="QuickQuote home">
      <span className="brand-mark" aria-hidden="true"><span>q</span><i /></span>
      <span>quickquote<span className="brand-period">.</span></span>
    </a>
  )
}

function ThemeControl() {
  const { theme, toggleTheme } = useTheme()
  return (
    <button
      className="theme-toggle"
      type="button"
      onClick={toggleTheme}
      aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}
    >
      {theme === 'light' ? '☾' : '☼'}
    </button>
  )
}

function FieldError({ message }: { message?: string }) {
  return message ? <small className="field-error" role="alert">{message}</small> : null
}

export default function RegisterPage() {
  const [step, setStep] = useState<1 | 2>(1)
  const [notice, setNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const form = useForm<OwnerRegistrationInput, undefined, OwnerRegistration>({
    resolver: zodResolver(ownerRegistrationSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      businessName: '',
      category: '',
      description: '',
      phone: '',
      city: '',
      showPhone: false,
    },
  })
  const createAccount = useMutation({ mutationFn: registerOwner })
  const errors = form.formState.errors

  async function continueToBusiness() {
    setNotice('')
    const isValid = await form.trigger(['fullName', 'email', 'password'])
    if (isValid) setStep(2)
  }

  async function submitRegistration(values: OwnerRegistration) {
    setNotice('')
    try {
      const account = await createAccount.mutateAsync(values)
      queryClient.setQueryData(currentOwnerQueryKey, account)
      navigate('/app', { replace: true })
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'We could not create your account. Please try again.')
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-topbar">
        <AuthLogo />
        <div className="auth-top-actions">
          <span>Already have a workspace?</span>
          <Link className="auth-top-link" to="/login">Sign in</Link>
          <ThemeControl />
        </div>
      </header>

      <main className="auth-layout">
        <aside className="auth-story">
          <div className="auth-orbit auth-orbit-one" aria-hidden="true" />
          <div className="auth-orbit auth-orbit-two" aria-hidden="true" />
          <p className="auth-kicker"><span>✳</span> A little more room to do great work</p>
          <h1>Your business deserves a flow that feels <em>like yours.</em></h1>
          <p className="auth-story-copy">Start with one business workspace. Your requests, clear quotes, and the jobs that follow can all find their place here.</p>

          <div className="auth-flow-card">
            <span className="flow-card-label">FROM FIRST HELLO TO JOB DONE</span>
            <div className="auth-flow-line">
              <span className="auth-flow-step"><i>↗</i><b>Request</b></span>
              <span className="auth-flow-connector" />
              <span className="auth-flow-step"><i>▤</i><b>Quote</b></span>
              <span className="auth-flow-connector" />
              <span className="auth-flow-step"><i>✦</i><b>Job</b></span>
            </div>
          </div>
          <div className="auth-story-note"><span>✓</span> Your link and QR code are ready as soon as your workspace is created.</div>
        </aside>

        <section className="auth-form-area" aria-labelledby="register-title">
          <div className="auth-form-card">
            <div className="form-progress" aria-label={'Step ' + step + ' of 2'}>
              <span className={step === 1 ? 'progress-step is-current' : 'progress-step is-complete'}><i>{step === 1 ? '01' : '✓'}</i> Your account</span>
              <span className="progress-rule"><i className={step === 2 ? 'is-complete' : ''} /></span>
              <span className={step === 2 ? 'progress-step is-current' : 'progress-step'}><i>02</i> Your business</span>
            </div>

            <div className="auth-form-heading">
              <p className="auth-form-kicker">{step === 1 ? 'LET’S GET YOU SET UP' : 'ONE MORE THING'}</p>
              <h2 id="register-title">{step === 1 ? 'Create your account.' : 'Tell us about your business.'}</h2>
              <p>{step === 1 ? 'A few details to make your workspace yours.' : 'We’ll use this to create your public business page.'}</p>
            </div>

            {notice && <div className="form-notice" role="alert">{notice}</div>}

            <form className="auth-form" noValidate onSubmit={form.handleSubmit(submitRegistration)}>
              {step === 1 ? (
                <>
                  <label className="form-field">
                    <span>Your name</span>
                    <input autoComplete="name" placeholder="e.g. Dami Adebayo" {...form.register('fullName')} aria-invalid={Boolean(errors.fullName)} />
                    <FieldError message={errors.fullName?.message} />
                  </label>
                  <label className="form-field">
                    <span>Email address</span>
                    <input type="email" autoComplete="email" placeholder="you@yourbusiness.com" {...form.register('email')} aria-invalid={Boolean(errors.email)} />
                    <FieldError message={errors.email?.message} />
                  </label>
                  <label className="form-field">
                    <span>Password <small>At least 10 characters</small></span>
                    <span className="password-wrap">
                      <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a strong password" {...form.register('password')} aria-invalid={Boolean(errors.password)} />
                      <button type="button" onClick={() => setShowPassword((showing) => !showing)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                    </span>
                    <FieldError message={errors.password?.message} />
                  </label>
                  <button className="auth-submit" type="button" onClick={continueToBusiness}>Continue <span>→</span></button>
                </>
              ) : (
                <>
                  <label className="form-field">
                    <span>Business name</span>
                    <input autoComplete="organization" placeholder="e.g. Dami’s Studio" {...form.register('businessName')} aria-invalid={Boolean(errors.businessName)} />
                    <FieldError message={errors.businessName?.message} />
                  </label>
                  <div className="form-row">
                    <label className="form-field">
                      <span>What do you do?</span>
                      <select {...form.register('category')} aria-invalid={Boolean(errors.category)}>
                        <option value="">Choose a category</option>
                        {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                      <FieldError message={errors.category?.message} />
                    </label>
                    <label className="form-field">
                      <span>City</span>
                      <input autoComplete="address-level2" placeholder="e.g. Lagos" {...form.register('city')} aria-invalid={Boolean(errors.city)} />
                      <FieldError message={errors.city?.message} />
                    </label>
                  </div>
                  <label className="form-field">
                    <span>Business phone</span>
                    <input type="tel" autoComplete="tel" placeholder="e.g. +234 803 123 4567" {...form.register('phone')} aria-invalid={Boolean(errors.phone)} />
                    <FieldError message={errors.phone?.message} />
                  </label>
                  <label className="form-field">
                    <span>Short description <small>Optional</small></span>
                    <textarea rows={3} placeholder="What should customers know about your work?" {...form.register('description')} aria-invalid={Boolean(errors.description)} />
                    <FieldError message={errors.description?.message} />
                  </label>
                  <label className="phone-sharing-option">
                    <input type="checkbox" {...form.register('showPhone')} />
                    <span><strong>Show this phone number on my business page</strong><small>Customers can tap to call you. You can change this later.</small></span>
                  </label>
                  <div className="auth-form-actions">
                    <button className="auth-back" type="button" onClick={() => { setNotice(''); setStep(1) }}>← Back</button>
                    <button className="auth-submit" type="submit" disabled={createAccount.isPending}>
                      {createAccount.isPending ? 'Creating workspace…' : 'Create my business page'} <span>→</span>
                    </button>
                  </div>
                </>
              )}
              <p className="auth-terms-note">By continuing, you create a QuickQuote business workspace. Use an email you can access for account recovery later.</p>
            </form>
          </div>
          <p className="auth-footnote">Your business link is yours to share. WhatsApp is optional.</p>
        </section>
      </main>
      <footer className="auth-footer"><span>QUICKQUOTE / FROM REQUEST TO JOB</span><span>Designed for clarity. Built to grow.</span></footer>
    </div>
  )
}

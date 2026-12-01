import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ownerLoginSchema, type OwnerLoginInput } from '@quickquote/shared'
import { ApiError, currentOwnerQueryKey, loginOwner } from '../api/auth.ts'
import { useTheme } from '../theme/ThemeProvider.tsx'

function AuthLogo() {
  return (
    <a className="brand auth-brand" href="/" aria-label="QuickQuote home">
      <span className="brand-mark" aria-hidden="true"><span>q</span><i /></span>
      <span>quickquote<span className="brand-period">.</span></span>
    </a>
  )
}

export default function LoginPage() {
  const [notice, setNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { theme, toggleTheme } = useTheme()
  const form = useForm<OwnerLoginInput>({
    resolver: zodResolver(ownerLoginSchema),
    defaultValues: { email: '', password: '' },
  })
  const signIn = useMutation({ mutationFn: loginOwner })

  async function handleSignIn(values: OwnerLoginInput) {
    setNotice('')
    try {
      const account = await signIn.mutateAsync(values)
      queryClient.setQueryData(currentOwnerQueryKey, account)
      navigate('/app', { replace: true })
    } catch (error) {
      setNotice(error instanceof ApiError ? error.message : 'We could not sign you in. Please try again.')
    }
  }

  return (
    <div className="auth-page auth-login-page">
      <header className="auth-topbar">
        <AuthLogo />
        <div className="auth-top-actions">
          <span>New to QuickQuote?</span>
          <Link className="auth-top-link" to="/register">Create an account</Link>
          <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}>{theme === 'light' ? '☾' : '☼'}</button>
        </div>
      </header>

      <main className="login-layout">
        <section className="login-art" aria-hidden="true">
          <div className="login-art-ring ring-one" />
          <div className="login-art-ring ring-two" />
          <div className="login-art-card"><span className="login-art-check">✓</span><span className="login-art-lines"><i /><i /><i /></span><span className="login-art-total">₦185,000</span></div>
          <div className="login-art-bubble bubble-request">↗ <span>New request</span></div>
          <div className="login-art-bubble bubble-job">✦ <span>Job started</span></div>
          <p>Good work picks up where you left off.</p>
        </section>

        <section className="login-form-area" aria-labelledby="login-title">
          <div className="auth-form-card login-card">
            <p className="auth-form-kicker">WELCOME BACK</p>
            <h1 id="login-title">Let’s pick up the work.</h1>
            <p className="login-intro">Sign in to open your business workspace.</p>
            {notice && <div className="form-notice" role="alert">{notice}</div>}

            <form className="auth-form" noValidate onSubmit={form.handleSubmit(handleSignIn)}>
              <label className="form-field">
                <span>Email address</span>
                <input type="email" autoComplete="email" placeholder="you@yourbusiness.com" {...form.register('email')} aria-invalid={Boolean(form.formState.errors.email)} />
                {form.formState.errors.email?.message && <small className="field-error" role="alert">{form.formState.errors.email.message}</small>}
              </label>
              <label className="form-field">
                <span>Password</span>
                <span className="password-wrap">
                  <input type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Your password" {...form.register('password')} aria-invalid={Boolean(form.formState.errors.password)} />
                  <button type="button" onClick={() => setShowPassword((showing) => !showing)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                </span>
                {form.formState.errors.password?.message && <small className="field-error" role="alert">{form.formState.errors.password.message}</small>}
              </label>
              <button className="auth-submit" type="submit" disabled={signIn.isPending}>{signIn.isPending ? 'Signing in…' : 'Sign in to QuickQuote'} <span>→</span></button>
            </form>
            <p className="login-create-note">Need a workspace? <Link to="/register">Create your business account</Link></p>
            <div className="login-security-note"><span>⌑</span><span>Your sign-in stays protected by a private, secure session.</span></div>
          </div>
          <p className="auth-footnote">Your next step is waiting in your workspace.</p>
        </section>
      </main>
      <footer className="auth-footer"><span>QUICKQUOTE / FROM REQUEST TO JOB</span><span>Designed for clarity. Built to grow.</span></footer>
    </div>
  )
}

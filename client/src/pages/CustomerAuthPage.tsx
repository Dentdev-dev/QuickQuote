import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  customerLoginSchema,
  customerRegistrationSchema,
  type CustomerAccount,
  type CustomerLoginInput,
  type CustomerRegistrationInput,
} from '@quickquote/shared'
import CustomerHeader from '../components/CustomerHeader.tsx'
import { ApiError } from '../api/auth.ts'
import { customerAccountQueryKey, loginCustomer, registerCustomer } from '../api/customer.ts'

type Mode = 'login' | 'register'

export default function CustomerAuthPage({ mode }: { mode: Mode }) {
  const [fields, setFields] = useState({ fullName: '', email: '', password: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showPassword, setShowPassword] = useState(false)
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const isRegister = mode === 'register'
  const next = searchParams.get('next')
  const safeNext = next?.startsWith('/customer') || next?.startsWith('/b/') ? next : '/customer/requests'

  const authMutation = useMutation<CustomerAccount, Error, CustomerRegistrationInput | CustomerLoginInput>({
    mutationFn: (input) => isRegister
      ? registerCustomer(input as CustomerRegistrationInput)
      : loginCustomer(input as CustomerLoginInput),
    onSuccess: (account) => {
      queryClient.setQueryData(customerAccountQueryKey, account)
      navigate(safeNext, { replace: true })
    },
  })

  function updateField(field: keyof typeof fields, value: string) {
    setFields((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const schema = isRegister ? customerRegistrationSchema : customerLoginSchema
    const parsed = schema.safeParse(isRegister ? fields : { email: fields.email, password: fields.password })
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form')
        nextErrors[key] = issue.message
      }
      setErrors(nextErrors)
      return
    }
    setErrors({})
    authMutation.mutate(parsed.data)
  }

  const mutationError = authMutation.error instanceof ApiError ? authMutation.error : null

  return (
    <div className="customer-auth-page customer-motion-page">
      <CustomerHeader action={<Link to={isRegister ? '/customer/sign-in' : '/customer/sign-up'}>{isRegister ? 'Sign in' : 'Create account'}</Link>} />
      <main className="customer-auth-layout">
        <section className="customer-auth-story">
          <span className="customer-kicker"><i /> YOUR WORK, YOUR WAY</span>
          <h1>{isRegister ? 'Keep every conversation in one place.' : 'Good to see you again.'}</h1>
          <p>{isRegister
            ? 'Create a free customer account to keep requests together and open estimates sent by businesses directly from your account.'
            : 'Pick up where you left off. Your requests and estimates are waiting in your account.'}</p>
          <div className="customer-auth-orbit" aria-hidden="true"><span>Q</span><i /><b /><em>✳</em></div>
          <div className="customer-auth-assurance"><span>✓</span> Guest requests stay easy. An account adds history when you want it.</div>
        </section>

        <section className="customer-auth-card" aria-labelledby="customer-auth-title">
          <p className="section-kicker">CUSTOMER ACCOUNT · {isRegister ? '01 / 01' : 'WELCOME BACK'}</p>
          <h2 id="customer-auth-title">{isRegister ? 'Create your account' : 'Sign in to continue'}</h2>
          <p className="customer-form-intro">{isRegister ? 'Start with the basics. You can request a quote as a guest too.' : 'Use the email and password for your QuickQuote customer account.'}</p>
          {mutationError && <div className="customer-form-alert" role="alert">{mutationError.message}</div>}
          <form className="customer-form" onSubmit={submit} noValidate>
            {isRegister && <label className="customer-field">
              <span>Your name</span>
              <input autoComplete="name" value={fields.fullName} onChange={(event) => updateField('fullName', event.target.value)} placeholder="e.g. Amara Okafor" aria-invalid={Boolean(errors.fullName)} />
              {errors.fullName && <small role="alert">{errors.fullName}</small>}
            </label>}
            <label className="customer-field">
              <span>Email address</span>
              <input type="email" autoComplete="email" value={fields.email} onChange={(event) => updateField('email', event.target.value)} placeholder="you@example.com" aria-invalid={Boolean(errors.email)} />
              {errors.email && <small role="alert">{errors.email}</small>}
            </label>
            <label className="customer-field">
              <span>Password</span>
              <span className="customer-password-field">
                <input type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} value={fields.password} onChange={(event) => updateField('password', event.target.value)} placeholder={isRegister ? 'At least 10 characters' : 'Your password'} aria-invalid={Boolean(errors.password)} />
                <button type="button" onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button>
              </span>
              {errors.password && <small role="alert">{errors.password}</small>}
            </label>
            <button className="button button-primary customer-submit" type="submit" disabled={authMutation.isPending}>
              {authMutation.isPending ? 'One moment…' : isRegister ? 'Create customer account' : 'Sign in to your account'} <span aria-hidden="true">↗</span>
            </button>
          </form>
          <p className="customer-auth-switch">{isRegister ? 'Already have an account?' : 'New to QuickQuote?'}{' '}
            <Link to={isRegister ? '/customer/sign-in' : '/customer/sign-up'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
          </p>
          <Link className="customer-back-home" to="/">← Back to the QuickQuote home page</Link>
        </section>
      </main>
      <footer className="customer-page-footer"><Link to="/">quickquote<span>.</span> · Home</Link><span>Your account keeps your activity together.</span></footer>
    </div>
  )
}

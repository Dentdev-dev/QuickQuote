import {
  customerAccountResponseSchema,
  customerEstimatesResponseSchema,
  customerRequestResponseSchema,
  customerRequestsResponseSchema,
  guestEstimateResponseSchema,
  type CustomerAccount,
  type CustomerLoginInput,
  type CustomerRegistrationInput,
  type CustomerRequestInput,
} from '@quickquote/shared'
import { ApiError } from './auth.ts'

type ApiErrorPayload = { error?: { code?: string; message?: string; fields?: Record<string, string[] | undefined> } }

export const customerAccountQueryKey = ['customer', 'account'] as const
export const customerRequestsQueryKey = ['customer', 'requests'] as const
export const customerEstimatesQueryKey = ['customer', 'estimates'] as const

async function responseError(response: Response): Promise<ApiError> {
  let payload: ApiErrorPayload = {}
  try { payload = await response.json() as ApiErrorPayload } catch { /* Keep a safe fallback. */ }
  return new ApiError(payload.error?.message ?? 'QuickQuote could not complete that request.', payload.error?.code, payload.error?.fields)
}

async function sendCustomerAuth(path: string, body: CustomerRegistrationInput | CustomerLoginInput): Promise<CustomerAccount> {
  const response = await fetch('/api/customer/auth/' + path, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw await responseError(response)
  return customerAccountResponseSchema.parse(await response.json()).data
}

export const registerCustomer = (input: CustomerRegistrationInput) => sendCustomerAuth('register', input)
export const loginCustomer = (input: CustomerLoginInput) => sendCustomerAuth('login', input)

export async function getCurrentCustomer(): Promise<CustomerAccount | null> {
  const response = await fetch('/api/customer/auth/me', { credentials: 'include', headers: { Accept: 'application/json' } })
  if (response.status === 401) return null
  if (!response.ok) throw await responseError(response)
  return customerAccountResponseSchema.parse(await response.json()).data
}

export async function logoutCustomer(): Promise<void> {
  const response = await fetch('/api/customer/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw await responseError(response)
}

export async function createCustomerRequest(slug: string, input: CustomerRequestInput) {
  const response = await fetch('/api/businesses/' + encodeURIComponent(slug) + '/requests', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (!response.ok) throw await responseError(response)
  return customerRequestResponseSchema.parse(await response.json()).data
}

export async function getCustomerRequests() {
  const response = await fetch('/api/customer/requests', { credentials: 'include', headers: { Accept: 'application/json' } })
  if (!response.ok) throw await responseError(response)
  return customerRequestsResponseSchema.parse(await response.json()).data
}

export async function getCustomerEstimates() {
  const response = await fetch('/api/customer/estimates', { credentials: 'include', headers: { Accept: 'application/json' } })
  if (!response.ok) throw await responseError(response)
  return customerEstimatesResponseSchema.parse(await response.json()).data
}

export async function getGuestEstimate(token: string) {
  const response = await fetch('/api/estimates/guest/' + encodeURIComponent(token), { headers: { Accept: 'application/json' } })
  if (!response.ok) throw await responseError(response)
  return guestEstimateResponseSchema.parse(await response.json()).data
}

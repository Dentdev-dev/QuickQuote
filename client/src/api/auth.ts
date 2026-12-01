import {
  ownerAccountResponseSchema,
  type OwnerAccount,
  type OwnerLoginInput,
  type OwnerRegistrationInput,
} from '@quickquote/shared'

type ApiErrorPayload = {
  error?: {
    code?: string
    message?: string
    fields?: Record<string, string[] | undefined>
  }
}

export class ApiError extends Error {
  code?: string
  fields?: Record<string, string[] | undefined>

  constructor(message: string, code?: string, fields?: Record<string, string[] | undefined>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.fields = fields
  }
}

export const currentOwnerQueryKey = ['auth', 'me'] as const

async function parseError(response: Response): Promise<ApiError> {
  let payload: ApiErrorPayload = {}
  try {
    payload = await response.json() as ApiErrorPayload
  } catch {
    // The user still gets a clear message if the API returned an empty error response.
  }

  return new ApiError(
    payload.error?.message ?? 'QuickQuote could not complete that request. Please try again.',
    payload.error?.code,
    payload.error?.fields,
  )
}

async function postOwnerData(url: string, body: OwnerRegistrationInput | OwnerLoginInput): Promise<OwnerAccount> {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) throw await parseError(response)
  return ownerAccountResponseSchema.parse(await response.json()).data
}

export function registerOwner(input: OwnerRegistrationInput): Promise<OwnerAccount> {
  return postOwnerData('/api/auth/register', input)
}

export function loginOwner(input: OwnerLoginInput): Promise<OwnerAccount> {
  return postOwnerData('/api/auth/login', input)
}

export async function getCurrentOwner(): Promise<OwnerAccount | null> {
  const response = await fetch('/api/auth/me', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })

  if (response.status === 401) return null
  if (!response.ok) throw await parseError(response)
  return ownerAccountResponseSchema.parse(await response.json()).data
}

export async function logoutOwner(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) throw await parseError(response)
}

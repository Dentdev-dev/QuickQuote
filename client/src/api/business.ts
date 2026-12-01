import { publicBusinessResponseSchema, type PublicBusiness } from '@quickquote/shared'
import { ApiError } from './auth.ts'

export async function getPublicBusiness(slug: string): Promise<PublicBusiness> {
  const response = await fetch(`/api/businesses/${encodeURIComponent(slug)}`, {
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    let message = 'We could not find this business page.'
    let code: string | undefined
    try {
      const body = await response.json() as { error?: { code?: string; message?: string } }
      message = body.error?.message ?? message
      code = body.error?.code
    } catch {
      // Keep the friendly fallback if the API response is empty.
    }
    throw new ApiError(message, code)
  }

  return publicBusinessResponseSchema.parse(await response.json()).data
}

import { healthResponseSchema } from '@quickquote/shared'

export async function getApiHealth() {
  const response = await fetch('/api/health', {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error('The QuickQuote API is not responding yet.')
  }

  return healthResponseSchema.parse(await response.json())
}

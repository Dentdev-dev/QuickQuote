export type OwnerPayment = {
  id: string
  amount: string
  currency: string
  method: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'OTHER'
  note: string
  receivedAt: string
  request: { reference: string; serviceName: string; contactName: string }
}

export type OwnerAnalytics = {
  currency: string
  currentMonth: { month: string; requests: number; completedJobs: number; moneyReceived: string }
  months: { month: string; requests: number; completedJobs: number; moneyReceived: string }[]
  recentPayments: OwnerPayment[]
}

export async function getOwnerAnalytics(): Promise<OwnerAnalytics> {
  const response = await fetch('/api/owner/analytics', {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } }
    throw new Error(body.error?.message ?? 'Could not load business analytics.')
  }
  return (await response.json()).data as OwnerAnalytics
}

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

type Notice = { id: string; title: string; message: string; href: string; readAt: string | null; createdAt: string }
export default function NotificationCenter() {
  const qc = useQueryClient()
  const query = useQuery({ queryKey: ['notifications'], queryFn: async (): Promise<Notice[]> => { const r = await fetch('/api/notifications', { credentials: 'include' }); if (!r.ok) return []; return (await r.json()).data as Notice[] }, staleTime: 30_000, retry: false })
  const notices = query.data ?? []
  const unread = notices.filter((item) => !item.readAt).length
  return <details className="notification-center"><summary aria-label={`${unread} unread notifications`}>Updates{unread > 0 && <i>{unread}</i>}</summary><div className="notification-popover"><strong>Your updates</strong>{notices.length ? notices.map((item) => <Link key={item.id} to={item.href} className={item.readAt ? 'notification-item' : 'notification-item is-unread'} onClick={() => { void fetch(`/api/notifications/${item.id}/read`, { method: 'PATCH', credentials: 'include' }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] })) }}><b>{item.title}</b><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleDateString()}</small></Link>) : <p>New requests, estimates, and reminders will show here.</p>}</div></details>
}

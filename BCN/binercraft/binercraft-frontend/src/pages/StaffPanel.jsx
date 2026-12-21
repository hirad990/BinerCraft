import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { API_BASE_URL, getToken } from '../lib/auth.js'
import Icon from '../components/Icon.jsx'

const labels = {
  'tickets.read': 'مشاهده صف تیکت‌ها',
  'tickets.reply': 'پاسخ به تیکت‌ها',
  'tickets.manage': 'تغییر وضعیت و اولویت تیکت‌ها',
  'applications.read': 'مشاهده درخواست‌های عضویت',
  'applications.review': 'بررسی و تعیین نتیجه درخواست‌ها',
}
const roleNames = {
  support: 'پشتیبانی', moderator: 'ناظر', builder: 'بیلدر',
  developer: 'توسعه‌دهنده', designer: 'طراح', content_creator: 'تولیدکننده محتوا',
}
const api = async (path, options = {}) => {
  const token = getToken()
  const response = await fetch(API_BASE_URL + '/api' + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(options.headers || {}) },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'درخواست ناموفق بود.')
  return data
}
const canWith = (permissions = [], permission) => permissions.includes(permission)

export default function StaffPanel() {
  const [profile, setProfile] = useState(null)
  const [tickets, setTickets] = useState([])
  const [applications, setApplications] = useState([])
  const [summary, setSummary] = useState({})
  const [replies, setReplies] = useState({})
  const [notes, setNotes] = useState({})
  const [active, setActive] = useState('overview')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const permissions = useMemo(() => profile?.permissions || [], [profile])
  const can = permission => permissions.includes(permission)

  const load = useCallback(async () => {
    setError('')
    const me = await api('/staff/me')
    const stats = await api('/staff/summary')
    setProfile({ ...me.user, permissions: me.permissions || [] })
    setSummary(stats)
    const rows = await Promise.all([
      canWith(me.permissions, 'tickets.read') ? api('/tickets') : Promise.resolve([]),
      canWith(me.permissions, 'applications.read') ? api('/applications') : Promise.resolve([]),
    ])
    setTickets(Array.isArray(rows[0]) ? rows[0] : [])
    setApplications(Array.isArray(rows[1]) ? rows[1] : [])
  }, [])

  useEffect(() => { load().catch(err => setError(err.message)) }, [load])

  async function updateTicket(ticket, body) {
    setBusy(true); setError(''); setNotice('')
    try {
      await api('/tickets/' + encodeURIComponent(ticket.id), { method: 'PATCH', body: JSON.stringify(body) })
      setNotice('تیکت به‌روزرسانی شد.')
      await load()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  async function updateApplication(application, status) {
    setBusy(true); setError(''); setNotice('')
    try {
      await api('/applications/' + encodeURIComponent(application.id), {
        method: 'PATCH',
        body: JSON.stringify({ status, staffNote: notes[application.id] ?? application.staffNote ?? '' }),
      })
      setNotice('نتیجه بررسی درخواست ذخیره شد.')
      await load()
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  const sections = [
    { id: 'overview', label: 'نمای کلی', icon: 'grid' },
    ...(can('tickets.read') ? [{ id: 'tickets', label: 'تیکت‌ها', icon: 'ticket' }] : []),
    ...(can('applications.read') ? [{ id: 'applications', label: 'درخواست‌های تیم', icon: 'users' }] : []),
  ]

  if (!profile && !error) return <main className="container mx-auto max-w-6xl px-4 py-14"><div className="bc-panel h-72 animate-pulse rounded-3xl"/></main>
  if (!profile) return <main className="container mx-auto max-w-3xl px-4 py-16"><div className="bc-panel rounded-3xl p-8 text-center"><Icon name="shield" size={34}/><h1 className="mt-4 text-2xl font-black text-white">دسترسی کارکنان</h1><p className="mt-3 text-sm leading-7 text-slate-400">{error || 'این حساب به پنل کارکنان دسترسی ندارد.'}</p><Link to="/profile" className="bc-button mt-6">بازگشت به حساب</Link></div></main>

  return <main className="container mx-auto max-w-7xl px-4 py-9 sm:py-12">
    <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div><span className="bc-kicker">BINERCRAFT STAFF CONSOLE</span><h1 className="mt-4 text-3xl font-black text-white sm:text-4xl">میز کار اعضای تیم</h1><p className="mt-2 text-sm text-slate-400">{profile.displayName || profile.username} · {roleNames[profile.staffRole] || (profile.role === 'admin' ? 'مدیر کل' : 'عضو تیم')}</p></div>
      <Link to="/profile" className="bc-button-secondary"><Icon name="user" size={17}/> حساب کاربری</Link>
    </header>
    {error && <div role="alert" className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 p-4 text-sm text-rose-200">{error}</div>}
    {notice && <div className="mb-5 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4 text-sm text-emerald-200">{notice}</div>}
    <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
      <aside className="bc-panel h-fit rounded-2xl p-3">
        {sections.map(item => <button key={item.id} onClick={() => setActive(item.id)} className={'mb-1 flex w-full items-center gap-3 rounded-xl px-4 py-3 text-right text-sm font-bold ' + (active === item.id ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:bg-white/5')}><Icon name={item.icon} size={18}/>{item.label}</button>)}
      </aside>
      <section className="bc-panel min-h-[540px] rounded-2xl p-5 sm:p-7">
        {active === 'overview' && <div>
          <h2 className="text-xl font-black text-white">خلاصه دسترسی‌ها و کارها</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[.03] p-5"><p className="text-sm text-slate-400">تیکت‌های باز</p><strong className="mt-2 block text-3xl font-black text-cyan-200">{summary.openTickets ?? '—'}</strong></div>
            <div className="rounded-xl border border-white/10 bg-white/[.03] p-5"><p className="text-sm text-slate-400">درخواست‌های در انتظار</p><strong className="mt-2 block text-3xl font-black text-cyan-200">{summary.pendingApplications ?? '—'}</strong></div>
          </div>
          <h3 className="mt-7 font-black text-white">دسترسی‌های فعال</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">{permissions.map(permission => <div key={permission} className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[.025] p-3 text-sm text-slate-300"><Icon name="check" size={16} className="text-emerald-300"/>{labels[permission] || permission}</div>)}</div>
        </div>}
        {active === 'tickets' && <div>
          <div className="mb-5 flex items-center justify-between gap-3"><div><h2 className="text-xl font-black text-white">صف پشتیبانی</h2><p className="mt-1 text-sm text-slate-400">{tickets.length} تیکت قابل مشاهده</p></div><button onClick={() => load().catch(err => setError(err.message))} className="bc-button-secondary"><Icon name="refresh" size={16}/> به‌روزرسانی</button></div>
          <div className="space-y-4">{tickets.length ? tickets.map(ticket => <article key={ticket.id} className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-black text-white">{ticket.subject || 'بدون عنوان'}</h3><p className="mt-1 text-xs text-slate-500">{ticket.username || ticket.userId} · {ticket.category || 'عمومی'} · {ticket.priority || 'normal'}</p></div>
              {can('tickets.manage') ? <select value={ticket.status || 'open'} onChange={event => updateTicket(ticket, { status: event.target.value })} className="input-field text-xs"><option value="open">باز</option><option value="pending">در انتظار</option><option value="resolved">حل‌شده</option><option value="closed">بسته</option></select> : <span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">{ticket.status || 'open'}</span>}
            </div>
            <div className="mt-4 space-y-2">{(ticket.messages || [{ message: ticket.message, sender: 'user' }]).map((message, index) => <div key={message.id || index} className="rounded-xl bg-slate-950/40 p-3"><p className="text-[11px] font-bold text-cyan-200">{message.sender === 'admin' || message.sender === 'staff' ? 'تیم BinerCraft' : 'کاربر'}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-slate-200">{message.message}</p></div>)}</div>
            {can('tickets.reply') && <form onSubmit={event => { event.preventDefault(); const message = (replies[ticket.id] || '').trim(); if (message) updateTicket(ticket, { message }).then(() => setReplies(current => ({ ...current, [ticket.id]: '' }))) }} className="mt-4 flex gap-2"><input value={replies[ticket.id] || ''} onChange={event => setReplies(current => ({ ...current, [ticket.id]: event.target.value }))} placeholder="پاسخ رسمی تیم..." className="input-field min-w-0 flex-1"/><button disabled={busy} className="bc-button disabled:opacity-50">ارسال</button></form>}
          </article>) : <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">تیکتی برای نمایش وجود ندارد.</p>}</div>
        </div>}
        {active === 'applications' && <div>
          <div className="mb-5"><h2 className="text-xl font-black text-white">بررسی درخواست‌های عضویت</h2><p className="mt-1 text-sm text-slate-400">{applications.length} درخواست قابل مشاهده</p></div>
          <div className="space-y-4">{applications.length ? applications.map(application => <article key={application.id} className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-black text-white">{application.username} · {application.position}</h3><span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">{application.status}</span></div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-300">{application.experience}</p><p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-400">{application.message}</p>
            {application.portfolio && <a href={application.portfolio} target="_blank" rel="noreferrer" className="mt-3 inline-block text-xs font-bold text-cyan-300">مشاهده نمونه‌کار</a>}
            <textarea rows={2} value={notes[application.id] ?? application.staffNote ?? ''} onChange={event => setNotes(current => ({ ...current, [application.id]: event.target.value }))} placeholder="یادداشت داخلی تیم..." className="input-field mt-4 w-full"/>
            {can('applications.review') && <div className="mt-3 flex flex-wrap gap-2">{['reviewing', 'accepted', 'rejected'].map(status => <button key={status} disabled={busy} onClick={() => updateApplication(application, status)} className="bc-button-secondary disabled:opacity-50">{status === 'reviewing' ? 'شروع بررسی' : status === 'accepted' ? 'پذیرفتن' : 'رد درخواست'}</button>)}</div>}
          </article>) : <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-500">درخواستی وجود ندارد.</p>}</div>
        </div>}
      </section>
    </div>
  </main>
}

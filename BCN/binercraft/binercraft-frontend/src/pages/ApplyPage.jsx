import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { refreshAuth } from '../lib/auth.js'
import Icon from '../components/Icon.jsx'

const positions = ['Builder', 'Developer', 'Helper', 'Moderator', 'Designer', 'Content Creator']
const statuses = { pending: 'در انتظار بررسی', reviewing: 'در حال بررسی', accepted: 'پذیرفته‌شده', rejected: 'رد شده' }
const formatDate = value => { try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) } catch { return '—' } }

export default function ApplyPage() {
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [user, setUser] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm] = useState({ position: positions[0], experience: '', portfolio: '', contact: '', message: '' })
  const pending = items.some(item => ['pending', 'reviewing'].includes(item.status))

  useEffect(() => {
    let alive = true
    refreshAuth().then(async current => {
      if (!alive) return
      if (!current) { navigate('/login', { replace: true }); return }
      setUser(current)
      const response = await fetch('/api/applications/mine', { headers: { Authorization: `Bearer ${current.token}` } })
      const data = await response.json().catch(() => [])
      if (alive && response.ok) setItems(Array.isArray(data) ? data : [])
    }).catch(err => alive && setError(err.message || 'خطا در دریافت درخواست‌ها')).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [navigate])

  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  async function submit(event) {
    event.preventDefault()
    if (!user?.token || pending) return
    setSaving(true); setError(''); setSuccess('')
    try {
      const response = await fetch('/api/applications', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(form) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'ثبت درخواست انجام نشد')
      setItems(current => [data, ...current])
      setSuccess('درخواست عضویت با موفقیت ثبت شد. نتیجه از طریق اعلان‌های حساب اطلاع‌رسانی می‌شود.')
      setForm({ position: positions[0], experience: '', portfolio: '', contact: '', message: '' })
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }

  if (loading) return <main className="container mx-auto max-w-5xl px-4 py-14"><div className="h-96 animate-pulse rounded-3xl bg-glass-bg"/></main>
  return <main className="container mx-auto max-w-5xl px-4 py-9 sm:py-14">
    <motion.header initial={reduceMotion ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mb-8"><span className="bc-kicker">BINERCRAFT TEAM</span><h1 className="mt-4 text-3xl font-black text-white sm:text-5xl">درخواست عضویت در تیم</h1><p className="mt-3 max-w-2xl text-sm leading-8 text-slate-400">اطلاعات و تجربه‌ات را ثبت کن. تیم مدیریت درخواست را بررسی می‌کند و نتیجه در اعلان‌های حساب نمایش داده می‌شود.</p></motion.header>
    {error && <div className="mb-5 rounded-xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
    {success && <div className="mb-5 rounded-xl border border-emerald-300/20 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-200">{success}</div>}
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <form onSubmit={submit} className="bc-panel space-y-5 rounded-2xl p-5 sm:p-7">
        <div className="flex items-center gap-3"><span className="bc-icon-box"><Icon name="file"/></span><div><h2 className="font-black text-white">فرم درخواست</h2><p className="text-xs text-slate-400">فیلدهای ستاره‌دار الزامی هستند.</p></div></div>
        <label className="block"><span className="mb-2 block text-sm font-bold text-slate-200">سمت موردنظر *</span><select value={form.position} onChange={e => update('position', e.target.value)} className="input-field w-full">{positions.map(position => <option key={position} value={position}>{position}</option>)}</select></label>
        <label className="block"><span className="mb-2 block text-sm font-bold text-slate-200">تجربه و مهارت‌ها *</span><textarea required rows={4} value={form.experience} onChange={e => update('experience', e.target.value)} placeholder="مهارت‌ها، سابقه فعالیت و نمونه کارهایی که انجام داده‌ای..." className="input-field w-full resize-y"/></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="block"><span className="mb-2 block text-sm font-bold text-slate-200">لینک نمونه‌کار</span><input value={form.portfolio} onChange={e => update('portfolio', e.target.value)} placeholder="https://..." className="input-field w-full"/></label><label className="block"><span className="mb-2 block text-sm font-bold text-slate-200">راه ارتباطی</span><input value={form.contact} onChange={e => update('contact', e.target.value)} placeholder="Discord ID یا ایمیل" className="input-field w-full"/></label></div>
        <label className="block"><span className="mb-2 block text-sm font-bold text-slate-200">چرا می‌خواهی عضو تیم شوی؟ *</span><textarea required rows={4} value={form.message} onChange={e => update('message', e.target.value)} placeholder="انگیزه و توضیحات تکمیلی..." className="input-field w-full resize-y"/></label>
        <button disabled={saving || pending} className="bc-button w-full disabled:cursor-not-allowed disabled:opacity-50">{saving ? 'در حال ثبت...' : pending ? 'یک درخواست در حال بررسی دارید' : 'ارسال درخواست عضویت'} <Icon name="arrow" size={18}/></button>
      </form>
      <aside className="space-y-5">
        <section className="bc-panel rounded-2xl p-5"><span className="bc-icon-box"><Icon name="shield"/></span><h2 className="mt-4 text-lg font-black text-white">فرآیند بررسی</h2><ol className="mt-4 space-y-4 text-sm text-slate-400"><li className="flex gap-3"><b className="text-cyan-300">01</b><span>ثبت اطلاعات و نمونه‌کار</span></li><li className="flex gap-3"><b className="text-cyan-300">02</b><span>بررسی توسط تیم مدیریت</span></li><li className="flex gap-3"><b className="text-cyan-300">03</b><span>اعلام نتیجه در اعلان‌های حساب</span></li></ol></section>
        <section className="bc-panel rounded-2xl p-5"><div className="flex items-center justify-between"><h2 className="font-black text-white">درخواست‌های قبلی</h2><span className="text-xs text-slate-500">{items.length.toLocaleString('fa-IR')}</span></div>{items.length ? <div className="mt-4 space-y-3">{items.map(item => <article key={item.id} className="rounded-xl border border-white/5 bg-white/[.025] p-3"><div className="flex items-center justify-between gap-2"><b className="text-sm text-slate-100">{item.position}</b><span className="text-[10px] text-cyan-200">{statuses[item.status] || item.status}</span></div><p className="mt-2 text-[10px] text-slate-500">{formatDate(item.createdAt)}</p>{item.staffNote && <p className="mt-2 border-t border-white/5 pt-2 text-xs leading-6 text-slate-400">{item.staffNote}</p>}</article>)}</div> : <p className="mt-4 text-sm text-slate-500">هنوز درخواستی ارسال نکرده‌ای.</p>}</section>
        <Link to="/profile" className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-bold text-slate-300 transition hover:border-cyan-300/25 hover:text-cyan-200"><Icon name="arrow" size={16}/> بازگشت به داشبورد</Link>
      </aside>
    </div>
  </main>
}

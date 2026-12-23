import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { getToken, readStoredUser, refreshAuth } from '../lib/auth.js'
import Icon from '../components/Icon.jsx'

const money = value => `${new Intl.NumberFormat('fa-IR').format(Number(value || 0))} تومان`
const date = value => { try { return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) } catch { return '—' } }
const fallbackAvatar = '/avatar-fallback.svg'
const formatPlaytime = value => {
  const seconds = Math.max(0, Number(value || 0))
  const hours = Math.floor(seconds / 3600)
  const days = Math.floor(hours / 24)
  const minutes = Math.floor((seconds % 3600) / 60)
  return days ? `${days.toLocaleString('fa-IR')} روز و ${(hours % 24).toLocaleString('fa-IR')} ساعت` : `${hours.toLocaleString('fa-IR')} ساعت و ${minutes.toLocaleString('fa-IR')} دقیقه`
}

function WorldBackdrop() {
  return <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1400 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="profileSky" x2="0" y2="1"><stop stopColor="#071a2a"/><stop offset="1" stopColor="#0b2940"/></linearGradient></defs>
    <rect width="1400" height="420" fill="url(#profileSky)"/>
    <g fill="#16415a" opacity=".68"><path d="M0 260 110 168l90 72 130-120 115 120 120-95 150 115 140-122 155 110 120-100 170 120v152H0Z"/><path d="M0 312 130 242l120 50 140-82 140 90 140-75 170 95 130-80 160 90 140-65 130 70v65H0Z" fill="#0d324b"/></g>
    <g fill="#0a2237"><path d="M0 350h1400v70H0z"/><path d="M85 350h60v-65h45v65h30v70H85zM310 350h52v-92h54v92h28v70H310zM1090 350h55v-75h52v75h35v70h-142z"/></g>
    <g fill="#20b6d6" opacity=".42"><path d="M90 94h6v6h-6zM320 74h5v5h-5zM760 120h8v8h-8zM1050 61h6v6h-6zM1245 145h5v5h-5z"/></g>
    <path d="M0 382h1400" stroke="#36d2ed" strokeOpacity=".25"/>
  </svg>
}

function Metric({ icon, label, value, sub }) {
  return <article className="profile-metric"><span className="bc-icon-box"><Icon name={icon}/></span><div className="min-w-0"><p className="text-xs text-slate-400">{label}</p><p className="mt-1 truncate text-xl font-black text-white">{value}</p>{sub && <p className="mt-1 truncate text-[11px] text-slate-500">{sub}</p>}</div></article>
}

export default function ProfilePage() {
  const [user, setUser] = useState(() => readStoredUser())
  const [loading, setLoading] = useState(true)
  const [tickets, setTickets] = useState([])
  const [notifications, setNotifications] = useState([])
  const [applications, setApplications] = useState([])
  const [error, setError] = useState('')
  const [minecraftLink, setMinecraftLink] = useState(null)
  const [minecraftCode, setMinecraftCode] = useState('')
  const [minecraftBusy, setMinecraftBusy] = useState(false)
  const [minecraftError, setMinecraftError] = useState('')
  const [minecraftNotice, setMinecraftNotice] = useState('')

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const current = await refreshAuth()
        if (!alive) return
        setUser(current || readStoredUser())
        if (current?.token || getToken()) {
          const token = current?.token || getToken()
          const headers = { Authorization: `Bearer ${token}` }
          const [t, n, a] = await Promise.all([
            fetch('/api/tickets', { headers }).then(r => r.ok ? r.json() : []),
            fetch('/api/notifications', { headers }).then(r => r.ok ? r.json() : []),
            fetch('/api/applications/mine', { headers }).then(r => r.ok ? r.json() : []),
          ])
          if (alive) { setTickets(Array.isArray(t) ? t : []); setNotifications(Array.isArray(n) ? n : []); setApplications(Array.isArray(a) ? a : []) }
        }
      } catch (err) { if (alive) setError(err.message || 'خطا در دریافت اطلاعات حساب') }
      finally { if (alive) setLoading(false) }
    }
    load()
    return () => { alive = false }
  }, [])

  const avatar = useMemo(() => user?.avatar || (user?.username ? `https://mc-heads.net/avatar/${encodeURIComponent(user.username)}/160` : fallbackAvatar), [user])
  const openTickets = tickets.filter(ticket => !['closed', 'resolved'].includes(ticket.status || 'open'))
  const unread = notifications.filter(item => !item.read && !item.isRead).length
  const pendingApplication = applications.find(item => ['pending', 'reviewing'].includes(item.status))
  const minecraftToken = user?.token || getToken()

  useEffect(() => {
    if (!minecraftToken) return undefined
    let alive = true
    const loadMinecraftLink = async () => {
      try {
        const response = await fetch('/api/minecraft/me', { headers: { Authorization: `Bearer ${minecraftToken}` }, cache: 'no-store' })
        const payload = await response.json().catch(() => ({}))
        if (response.ok && alive) {
          setMinecraftLink(payload)
          if (payload.linked) setMinecraftCode('')
        }
      } catch { /* The account dashboard remains usable when Minecraft is offline. */ }
    }
    loadMinecraftLink()
    const timer = window.setInterval(loadMinecraftLink, 15000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [minecraftToken])

  const createMinecraftCode = async () => {
    if (!minecraftToken) return
    setMinecraftBusy(true); setMinecraftError(''); setMinecraftNotice('')
    try {
      const response = await fetch('/api/minecraft/link-code', { method: 'POST', headers: { Authorization: `Bearer ${minecraftToken}` } })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'ساخت کد اتصال ناموفق بود.')
      setMinecraftCode(payload.code || '')
      setMinecraftNotice('کد اتصال ساخته شد و تا ۵ دقیقه اعتبار دارد.')
    } catch (requestError) {
      setMinecraftError(requestError.message || 'ساخت کد اتصال ناموفق بود.')
    } finally { setMinecraftBusy(false) }
  }

  const disconnectMinecraft = async () => {
    if (!minecraftToken || !window.confirm('اتصال حساب Minecraft از حساب BinerCraft قطع شود؟')) return
    setMinecraftBusy(true); setMinecraftError(''); setMinecraftNotice('')
    try {
      const response = await fetch('/api/minecraft/link', { method: 'DELETE', headers: { Authorization: `Bearer ${minecraftToken}` } })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'قطع اتصال ناموفق بود.')
      setMinecraftLink({ linked: false }); setMinecraftCode('')
      setMinecraftNotice('اتصال حساب Minecraft قطع شد.')
    } catch (requestError) {
      setMinecraftError(requestError.message || 'قطع اتصال ناموفق بود.')
    } finally { setMinecraftBusy(false) }
  }

  const copyMinecraftCode = async () => {
    try { await navigator.clipboard.writeText(minecraftCode); setMinecraftNotice('کد اتصال کپی شد.') }
    catch { setMinecraftError('امکان کپی خودکار وجود ندارد؛ کد را دستی کپی کنید.') }
  }

  if (loading) return <main className="container mx-auto max-w-7xl px-4 py-12"><div className="h-[520px] animate-pulse rounded-3xl border border-glass-border bg-glass-bg"/></main>
  if (!user) return <main className="container mx-auto max-w-3xl px-4 py-16 text-center"><div className="bc-panel rounded-3xl p-10"><span className="bc-icon-box"><Icon name="user" size={28}/></span><h1 className="mt-5 text-2xl font-black text-white">برای مشاهده داشبورد وارد شوید</h1><Link to="/login" className="bc-button mt-6">ورود به حساب</Link></div></main>

  return (
    <main className="container mx-auto max-w-[1440px] px-4 py-7 sm:py-10">
      {error && <div className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_76px]">
        <div className="min-w-0 space-y-5">
          <section className="profile-cover relative min-h-[182px] overflow-hidden rounded-[1.6rem] border border-cyan-300/15">
            <WorldBackdrop/>
            <div className="absolute inset-0 bg-gradient-to-l from-[#061321]/25 via-transparent to-[#061321]/55"/>
            <div className="relative flex min-h-[182px] flex-col justify-between gap-5 p-5 sm:flex-row sm:items-end sm:p-7">
              <div className="flex items-center gap-4 sm:gap-5">
                <img src={avatar} onError={e => { e.currentTarget.src = fallbackAvatar }} alt="تصویر پروفایل Minecraft" className="h-[76px] w-[76px] rounded-2xl border-2 border-cyan-300/50 bg-slate-900 object-cover shadow-xl sm:h-[92px] sm:w-[92px]"/>
                <div className="min-w-0"><p className="text-xs font-bold tracking-widest text-cyan-200">BINERCRAFT ACCOUNT</p><h1 className="mt-1 truncate text-2xl font-black text-white sm:text-3xl">{user.displayName || user.username}</h1><p className="mt-1 text-sm text-slate-300">@{user.username}</p><div className="mt-2 flex items-center gap-2 text-xs text-cyan-200"><span className="h-1.5 w-1.5 rounded-full bg-cyan-300"/> حساب فعال</div></div>
              </div>
              <Link to="/settings" className="bc-button-secondary self-start sm:self-auto"><Icon name="settings" size={17}/> ویرایش حساب</Link>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric icon="wallet" label="کیف پول" value={money(user.wallet)} sub="موجودی فعلی حساب"/>
            <Metric icon="crown" label="رتبه سرور" value={minecraftLink?.linked ? minecraftLink.rank || 'member' : user.rank || 'بدون رنک'} sub="رتبه Minecraft"/>
            <Metric icon="clock" label="زمان بازی" value={minecraftLink?.linked ? formatPlaytime(minecraftLink.playtimeSeconds) : user.playtime || 'نامشخص'} sub="زمان ثبت‌شده در شبکه"/>
            <Metric icon="shield" label="وضعیت حساب" value="فعال" sub={user.role === 'admin' ? 'مدیر سامانه' : 'عضو BinerCraft'}/>
          </section>

          <section className="bc-panel rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
              <div>
                <p className="text-[11px] font-black tracking-widest text-cyan-300">BINERCONNECTOR</p>
                <h2 className="mt-1 text-lg font-black text-white">اتصال حساب Minecraft</h2>
                <p className="mt-1 max-w-3xl text-xs leading-6 text-slate-400">حساب Minecraft خود را با یک کد یک‌بارمصرف به حساب BinerCraft متصل کن تا رتبه و زمان بازی تمام سرورها در پروفایلت نمایش داده شود.</p>
              </div>
              {minecraftLink?.linked && <span className="inline-flex h-fit items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-xs font-bold text-emerald-300"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300"/> متصل</span>}
            </div>
            {minecraftLink?.linked ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-white/5 bg-white/[.025] p-3"><p className="text-xs text-slate-400">نام Minecraft</p><strong className="mt-1.5 block text-base font-black text-white">{minecraftLink.username}</strong></div>
                <div className="rounded-xl border border-white/5 bg-white/[.025] p-3"><p className="text-xs text-slate-400">رتبه شبکه</p><strong className="mt-1.5 block text-base font-black text-cyan-200">{minecraftLink.rank || 'member'}</strong></div>
                <div className="rounded-xl border border-white/5 bg-white/[.025] p-3"><p className="text-xs text-slate-400">زمان بازی کلی</p><strong className="mt-1.5 block text-base font-black text-white">{formatPlaytime(minecraftLink.playtimeSeconds)}</strong></div>
                <div className="rounded-xl border border-white/5 bg-white/[.025] p-3"><p className="text-xs text-slate-400">وضعیت بازی</p><strong className={`mt-1.5 block text-base font-black ${minecraftLink.online ? 'text-emerald-300' : 'text-slate-300'}`}>{minecraftLink.online ? 'آنلاین' : 'آفلاین'}</strong><p className="mt-1 text-[11px] text-slate-500">{minecraftLink.servers?.map(server => server.name).join('، ') || 'در حال حاضر روی سروری نیست'}</p></div>
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 xl:col-span-4 pt-1">
                  <p className="text-xs text-slate-500">UUID: <span className="font-mono">{minecraftLink.uuid}</span></p>
                  <button type="button" disabled={minecraftBusy} onClick={disconnectMinecraft} className="rounded-xl border border-rose-400/20 px-4 py-2.5 text-sm font-bold text-rose-300 transition hover:bg-rose-400/10 disabled:opacity-50">{minecraftBusy ? 'در حال انجام...' : 'قطع اتصال'}</button>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-cyan-300/10 bg-cyan-300/[.035] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-white">۱. ساخت کد اتصال</p>
                    <span className="rounded-full border border-amber-300/15 bg-amber-300/[.06] px-2.5 py-1 text-[10px] font-bold text-amber-200">۵ دقیقه اعتبار</span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button type="button" disabled={minecraftBusy} onClick={createMinecraftCode} className="rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-black text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50">{minecraftBusy ? 'در حال ساخت...' : minecraftCode ? 'ساخت کد جدید' : 'ساخت کد ۶ رقمی'}</button>
                    {minecraftCode && <div className="flex items-center gap-2 rounded-lg border border-cyan-300/15 bg-slate-950 px-3 py-1.5">
                      <code dir="ltr" className="font-mono text-lg font-black tracking-[.25em] text-cyan-200">{minecraftCode}</code>
                      <button type="button" onClick={copyMinecraftCode} className="rounded-md border border-white/10 px-2 py-1.5 text-[10px] font-bold text-slate-200 transition hover:bg-white/5">کپی</button>
                    </div>}
                  </div>
                  <p className="mt-2 text-[11px] leading-5 text-slate-400">{minecraftCode ? 'این کد یک‌بارمصرف است؛ آن را فقط در سرور خود وارد کن.' : 'برای شروع، یک کد موقت و یک‌بارمصرف بساز.'}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/25 p-4">
                  <p className="text-sm font-bold text-white">۲. اجرای دستور در سرور</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-400">وارد سرور Minecraft شو و دستور زیر را اجرا کن:</p>
                  <code dir="ltr" className="mt-3 block overflow-x-auto rounded-lg border border-white/5 bg-slate-950 px-3 py-2.5 text-left font-mono text-sm text-cyan-200">/connect-site {minecraftCode || 'کد۶رقمی'}</code>
                  <p className="mt-2 text-[11px] leading-5 text-slate-400">بعد از تأیید داخل بازی، اتصال حساب در همین صفحه خودکار به‌روزرسانی می‌شود.</p>
                </div>
              </div>
            )}
            {minecraftError && <p className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-200">{minecraftError}</p>}
            {minecraftNotice && <p className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-200">{minecraftNotice}</p>}
          </section>

          <section className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
            <article className="bc-panel min-w-0 rounded-2xl p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-[11px] font-black tracking-widest text-cyan-300">ACCOUNT ACTIVITY</p><h2 className="mt-1 text-lg font-black text-white">اعلان‌ها</h2></div><Link to="/notifications" className="text-xs font-bold text-cyan-300">مشاهده همه</Link></div>
              {notifications.length ? <div className="space-y-3">{notifications.slice(0, 4).map(item => <div key={item.id} className="flex gap-3 rounded-xl border border-white/5 bg-white/[.025] p-3"><span className="bc-icon-box h-9 w-9 shrink-0"><Icon name="bell" size={17}/></span><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="text-sm font-bold text-slate-100">{item.title || 'اعلان BinerCraft'}</p>{!item.read && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-300"/>}</div><p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-400">{item.message || item.content || ''}</p><p className="mt-1 text-[10px] text-slate-500">{date(item.createdAt)}</p></div></div>)}</div> : <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center"><Icon name="bell" size={27} className="mx-auto text-slate-500"/><p className="mt-3 text-sm text-slate-400">اعلان جدیدی وجود ندارد.</p></div>}
              <div className="mt-4 flex items-center justify-between rounded-xl bg-cyan-400/[.06] px-4 py-3"><span className="text-xs text-slate-300">اعلان‌های خوانده‌نشده</span><strong className="text-sm text-cyan-200">{unread.toLocaleString('fa-IR')}</strong></div>
            </article>

            <article className="bc-panel min-w-0 rounded-2xl p-5 sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-[11px] font-black tracking-widest text-cyan-300">SUPPORT CENTER</p><h2 className="mt-1 text-lg font-black text-white">تیکت‌های پشتیبانی</h2></div><Link to="/support" className="text-xs font-bold text-cyan-300">تیکت جدید <span aria-hidden="true">+</span></Link></div>
              <div className="mb-4 grid grid-cols-2 gap-3"><div className="rounded-xl border border-emerald-400/15 bg-emerald-400/[.06] p-3"><p className="text-[11px] text-slate-400">در حال پیگیری</p><strong className="mt-1 block text-xl font-black text-emerald-300">{openTickets.length.toLocaleString('fa-IR')}</strong></div><div className="rounded-xl border border-cyan-300/15 bg-cyan-300/[.05] p-3"><p className="text-[11px] text-slate-400">کل درخواست‌ها</p><strong className="mt-1 block text-xl font-black text-cyan-200">{tickets.length.toLocaleString('fa-IR')}</strong></div></div>
              {tickets.length ? <div className="space-y-2">{tickets.slice(0, 3).map(ticket => <Link key={ticket.id} to="/support" className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[.025] p-3 transition hover:border-cyan-300/20 hover:bg-cyan-300/[.04]"><span className="min-w-0"><strong className="block truncate text-sm text-slate-100">{ticket.subject}</strong><small className="mt-1 block text-[10px] text-slate-500">{date(ticket.createdAt)}</small></span><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${['closed', 'resolved'].includes(ticket.status) ? 'bg-slate-500/10 text-slate-400' : 'bg-emerald-400/10 text-emerald-300'}`}>{['closed', 'resolved'].includes(ticket.status) ? 'بسته' : 'باز'}</span></Link>)}</div> : <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center"><Icon name="ticket" size={27} className="mx-auto text-slate-500"/><p className="mt-3 text-sm text-slate-400">هنوز تیکتی ثبت نکرده‌اید.</p><Link to="/support" className="mt-3 inline-block text-xs font-bold text-cyan-300">ثبت اولین تیکت</Link></div>}
            </article>
          </section>

          <section className="bc-panel rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><p className="text-[11px] font-black tracking-widest text-cyan-300">TEAM APPLICATION</p><h2 className="mt-1 text-lg font-black text-white">عضویت در تیم BinerCraft</h2><p className="mt-2 text-sm text-slate-400">برای پیوستن به تیم، درخواست خود را ارسال و از همین داشبورد پیگیری کنید.</p></div><Link to="/apply" className="bc-button-secondary shrink-0"><Icon name="file" size={17}/> {pendingApplication ? 'پیگیری درخواست' : 'ثبت درخواست'}</Link></div>
            {pendingApplication && <p className="mt-4 rounded-xl border border-amber-300/15 bg-amber-300/[.06] px-4 py-3 text-xs text-amber-100">یک درخواست با وضعیت «{pendingApplication.status === 'pending' ? 'در انتظار بررسی' : 'در حال بررسی'}» ثبت کرده‌اید.</p>}
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            <Link to="/shop" className="bc-panel rounded-2xl p-5 transition hover:border-cyan-300/30"><span className="bc-icon-box"><Icon name="cart"/></span><h3 className="mt-4 font-black text-white">فروشگاه</h3><p className="mt-1 text-xs text-slate-400">خرید رتبه‌ها و محصولات</p></Link>
            <Link to="/orders" className="bc-panel rounded-2xl p-5 transition hover:border-cyan-300/30"><span className="bc-icon-box"><Icon name="file"/></span><h3 className="mt-4 font-black text-white">سفارش‌ها</h3><p className="mt-1 text-xs text-slate-400">مشاهده سوابق خرید</p></Link>
            <Link to="/wallet" className="bc-panel rounded-2xl p-5 transition hover:border-cyan-300/30"><span className="bc-icon-box"><Icon name="wallet"/></span><h3 className="mt-4 font-black text-white">کیف پول</h3><p className="mt-1 text-xs text-slate-400">مدیریت موجودی حساب</p></Link>
          </section>
        </div>

        <aside className="hidden xl:block"><div className="sticky top-24 flex flex-col items-center gap-3 rounded-2xl border border-cyan-300/10 bg-[#091a2a]/90 py-4 shadow-xl"><Link to="/profile" title="داشبورد" className="profile-rail-item active"><Icon name="grid"/></Link><Link to="/support" title="پشتیبانی" className="profile-rail-item"><Icon name="ticket"/></Link><Link to="/wallet" title="کیف پول" className="profile-rail-item"><Icon name="wallet"/></Link><Link to="/orders" title="سفارش‌ها" className="profile-rail-item"><Icon name="file"/></Link><Link to="/settings" title="تنظیمات" className="profile-rail-item"><Icon name="settings"/></Link><span className="my-2 h-12 w-px bg-cyan-300/15"/><Link to="/apply" title="درخواست عضویت" className="profile-rail-item"><Icon name="users"/></Link></div></aside>
      </div>
    </main>
  )
}

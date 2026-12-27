import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import axios from 'axios'
import { API_BASE_URL, refreshAuth } from '../lib/auth.js'

const Icon = ({ name, size = 20 }) => {
  const paths = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4 3.4-6 8-6s7.3 2 8 6" /></>,
    save: <><path d="M5 4h14v16H5z" /><path d="M8 4v5h8V4M8 20v-5h8v5" /></>,
    camera: <><path d="M4 7h4l1.5-2h5L16 7h4v12H4z" /><circle cx="12" cy="13" r="3" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    discord: <path d="M19.7 5.3A18.8 18.8 0 0 0 15 3.8l-.6 1.2a17.3 17.3 0 0 0-4.8 0L9 3.8a18.8 18.8 0 0 0-4.7 1.5C1.4 9.6.6 13.8 1 17.9a19 19 0 0 0 5.8 2.9l1.2-2a12 12 0 0 1-1.9-.9l.5-.4a13.6 13.6 0 0 0 10.8 0l.5.4a12 12 0 0 1-1.9.9l1.2 2a19 19 0 0 0 5.8-2.9c.5-4.8-.8-8.9-3.3-12.6ZM8.5 15.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" />
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

const avatarFallback = name => `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'BinerCraft')}&background=2563eb&color=fff&size=240`

const discordErrorMessage = {
  cancelled: 'اتصال به Discord لغو شد.',
  provider_failed: 'ارتباط با Discord ناموفق بود. دوباره تلاش کنید.',
  invalid_state: 'درخواست اتصال معتبر نیست. دوباره تلاش کنید.',
  email_not_verified: 'ایمیل حساب Discord باید تأیید شده باشد.',
  account_conflict: 'این حساب Discord به یک حساب BinerCraft دیگر متصل است.',
  already_linked: 'برای این حساب BinerCraft قبلاً یک Discord متصل شده است.',
  account_missing: 'حساب BinerCraft پیدا نشد. دوباره وارد شوید.',
  config_missing: 'اتصال Discord هنوز روی سرور پیکربندی نشده است.',
}

export default function AccountSettingsPage() {
  const [user, setUser] = useState(null)
  const [form, setForm] = useState({ username: '', displayName: '', email: '', password: '', avatar: '', bio: '', profession: '' })
  const [busy, setBusy] = useState(false)
  const [discordBusy, setDiscordBusy] = useState(false)
  const [msg, setMsg] = useState({ type: '', text: '' })
  const navigate = useNavigate()

  useEffect(() => {
    let alive = true
    const params = new URLSearchParams(window.location.search)
    const linked = params.get('discord') === 'linked'
    const discordError = params.get('discord_error')
    if (linked) setMsg({ type: 'ok', text: 'حساب Discord با موفقیت به BinerCraft متصل شد.' })
    else if (discordError) setMsg({ type: 'error', text: discordErrorMessage[discordError] || 'اتصال Discord انجام نشد.' })
    if (linked || discordError) window.history.replaceState({}, '', window.location.pathname)

    refreshAuth().then(u => {
      if (!alive) return
      if (!u) {
        navigate('/login', { replace: true })
        return
      }
      setUser(u)
      setForm({
        username: u.username || '',
        displayName: u.displayName || '',
        email: u.email || '',
        password: '',
        avatar: u.avatar || '',
        bio: u.bio || '',
        profession: u.profession || u.prof || '',
      })
    })
    return () => { alive = false }
  }, [navigate])

  const update = (key, value) => setForm(f => ({ ...f, [key]: value }))

  const chooseAvatar = e => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) return setMsg({ type: 'error', text: 'فقط فایل تصویری انتخاب کنید.' })
    if (file.size > 500 * 1024) return setMsg({ type: 'error', text: 'حجم آواتار باید کمتر از ۵۰۰ کیلوبایت باشد.' })
    const reader = new FileReader()
    reader.onload = () => update('avatar', String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  const connectDiscord = async () => {
    if (!user?.token || discordBusy) return
    setDiscordBusy(true)
    setMsg({ type: '', text: '' })
    try {
      const response = await axios.get(`${API_BASE_URL}/api/auth/discord?mode=link`, {
        headers: { Authorization: `Bearer ${user.token}` },
      })
      const authorizeUrl = response.data?.url
      if (!authorizeUrl || !authorizeUrl.startsWith('https://discord.com/oauth2/authorize?')) {
        throw new Error('آدرس اتصال Discord معتبر نیست.')
      }
      window.location.assign(authorizeUrl)
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || err.message || 'شروع اتصال Discord انجام نشد.' })
      setDiscordBusy(false)
    }
  }

  const save = async e => {
    e.preventDefault()
    if (!user?.token) return
    setBusy(true)
    setMsg({ type: '', text: '' })
    try {
      const payload = {
        username: form.username,
        displayName: form.displayName,
        email: form.email,
        avatar: form.avatar,
        bio: form.bio,
        profession: form.profession,
      }
      if (form.password) payload.password = form.password
      const r = await axios.patch('/api/account', payload, { headers: { Authorization: `Bearer ${user.token}` } })
      const next = { ...user, ...r.data, token: user.token }
      localStorage.setItem('user', JSON.stringify(next))
      localStorage.setItem('binercraft_user_token', user.token)
      setUser(next)
      setForm(f => ({ ...f, password: '' }))
      setMsg({ type: 'ok', text: 'اطلاعات حساب با موفقیت ذخیره شد.' })
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error || 'ذخیره اطلاعات انجام نشد.' })
    } finally {
      setBusy(false)
    }
  }

  if (!user) return <main className="container mx-auto max-w-4xl px-4 py-14"><div className="h-96 animate-pulse rounded-3xl border border-glass-border bg-glass-bg/50" /></main>

  return (
    <main className="container mx-auto max-w-4xl px-4 py-10 sm:py-14">
      <div className="mb-6">
        <Link to="/profile" className="inline-flex items-center gap-2 text-sm font-bold text-primary-600 dark:text-primary-400"><Icon name="arrow" size={17} /> بازگشت به پروفایل</Link>
      </div>
      <section className="overflow-hidden rounded-[2rem] border border-glass-border bg-glass-bg/50 shadow-xl">
        <header className="border-b border-glass-border bg-gradient-to-br from-primary-600/15 via-background to-purple-600/10 p-6 sm:p-8">
          <div className="flex items-center gap-4">
            <span className="rounded-2xl bg-primary-500/10 p-3 text-primary-500"><Icon name="user" size={28} /></span>
            <div><h1 className="text-2xl font-black sm:text-3xl">تنظیمات حساب</h1><p className="mt-1 text-text-secondary">مدیریت اطلاعات حساب، ایمیل، رمز عبور و آواتار.</p></div>
          </div>
        </header>

        <form onSubmit={save} className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <img src={form.avatar || avatarFallback(form.displayName || form.username)} alt="آواتار" className="h-28 w-28 rounded-3xl border-4 border-background object-cover shadow-lg" onError={e => { e.currentTarget.src = avatarFallback(form.displayName || form.username) }} />
            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-glass-border bg-glass-bg px-4 py-3 font-bold transition hover:border-primary-500/40"><Icon name="camera" size={18} /> انتخاب آواتار<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={chooseAvatar} /></label>
              <p className="mt-2 text-xs text-text-secondary">PNG، JPG، WEBP یا GIF · حداکثر ۵۰۰KB</p>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            {[
              ['displayName', 'نام نمایشی', 'text'],
              ['username', 'نام کاربری', 'text'],
              ['email', 'ایمیل', 'email'],
              ['password', 'رمز عبور جدید (اختیاری)', 'password'],
            ].map(([key, label, type]) => (
              <label key={key} className="block">
                <span className="mb-2 block text-sm font-bold">{label}</span>
                <input type={type} value={form[key]} onChange={e => update(key, e.target.value)} className="w-full rounded-2xl border border-glass-border bg-background/70 px-4 py-3 outline-none transition focus:border-primary-500" autoComplete={key === 'password' ? 'new-password' : 'off'} />
              </label>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-bold">درباره من (Bio)</span>
              <textarea rows={4} maxLength={500} value={form.bio} onChange={e => update('bio', e.target.value)} placeholder="کمی درباره خودت بنویس..." className="w-full resize-y rounded-2xl border border-glass-border bg-background/70 px-4 py-3 leading-7 outline-none transition focus:border-primary-500" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-bold">حرفه / تخصص (Profession)</span>
              <input type="text" maxLength={80} value={form.profession} onChange={e => update('profession', e.target.value)} placeholder="مثلاً توسعه‌دهنده، طراح یا دانش‌آموز" className="w-full rounded-2xl border border-glass-border bg-background/70 px-4 py-3 outline-none transition focus:border-primary-500" />
              <span className="mt-2 block text-xs text-text-secondary">این مورد همراه نام و Bio در پروفایل عمومی نمایش داده می‌شود.</span>
            </label>
          </div>

          <section className="flex flex-col gap-4 rounded-2xl border border-glass-border bg-background/50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="rounded-xl bg-[#5865F2]/10 p-2.5 text-[#5865F2]"><Icon name="discord" size={22} /></span>
              <div>
                <h2 className="font-black">حساب Discord</h2>
                <p className="mt-1 text-sm text-text-secondary">{user.discordLinked ? 'حساب Discord به پروفایل BinerCraft متصل است.' : 'برای ورود آسان‌تر، حساب Discord خود را متصل کن.'}</p>
              </div>
            </div>
            {user.discordLinked
              ? <span className="inline-flex items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-2.5 text-sm font-bold text-emerald-600">متصل است</span>
              : <button type="button" onClick={connectDiscord} disabled={discordBusy} className="rounded-xl bg-[#5865F2] px-4 py-3 text-sm font-black text-white transition hover:bg-[#4752C4] disabled:opacity-60">{discordBusy ? 'در حال اتصال…' : 'اتصال به Discord'}</button>}
          </section>

          {msg.text && <div className={`rounded-2xl border p-4 text-sm font-bold ${msg.type === 'ok' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600' : 'border-red-500/20 bg-red-500/10 text-red-500'}`}>{msg.text}</div>}
          <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-primary-600 px-5 py-4 font-black text-white shadow-lg shadow-primary-600/20 disabled:cursor-not-allowed disabled:opacity-60"><Icon name="save" size={19} />{busy ? 'در حال ذخیره…' : 'ذخیره تغییرات'}</button>
        </form>
      </section>
    </main>
  )
}

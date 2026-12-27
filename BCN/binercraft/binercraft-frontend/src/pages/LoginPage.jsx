import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import axios from 'axios'
import { Link, useNavigate } from 'react-router-dom'
import { API_BASE_URL, saveToken } from '../lib/auth'

const Icon = ({ size = 52 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m12 3 7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7l7-4Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

const discordErrors = {
  config_missing: 'ورود با Discord هنوز روی سرور پیکربندی نشده است.',
  cancelled: 'ورود با Discord لغو شد.',
  invalid_state: 'درخواست ورود معتبر نیست. دوباره تلاش کنید.',
  missing_code: 'Discord کد ورود را ارسال نکرد.',
  provider_failed: 'ارتباط با Discord ناموفق بود. دوباره تلاش کنید.',
  invalid_profile: 'اطلاعات حساب Discord معتبر نیست.',
  email_not_verified: 'برای ورود، ایمیل حساب Discord باید تأیید شده باشد.',
  account_conflict: 'این ایمیل یا حساب Discord به حساب دیگری متصل است.',
  username_conflict: 'ساخت نام کاربری انجام نشد. با پشتیبانی تماس بگیرید.',
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const reduce = useReducedMotion()

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('discord_code')
    const oauthError = params.get('discord_error')

    if (!code && !oauthError) return undefined

    window.history.replaceState({}, '', window.location.pathname)

    if (!code) {
      setError(discordErrors[oauthError] || 'ورود با Discord انجام نشد.')
      return undefined
    }

    setLoading(true)
    axios.post(`${API_BASE_URL}/api/auth/discord/exchange`, { code })
      .then(({ data }) => {
        if (!active) return
        if (!data?.token || !data?.user) throw new Error('سرور نشست ورود را ایجاد نکرد.')
        saveToken(data.token)
        localStorage.setItem('user', JSON.stringify({ ...data.user, token: data.token }))
        window.dispatchEvent(new Event('binercraft-auth-changed'))
        navigate('/', { replace: true })
      })
      .catch((err) => {
        if (!active) return
        setError(err.response?.data?.error || err.message || 'تکمیل ورود با Discord انجام نشد.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [navigate])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await axios.post('/api/users/login', { identifier, password })
      if (!data.token) throw new Error('سرور توکن ورود را ایجاد نکرد.')
      saveToken(data.token)
      localStorage.setItem('user', JSON.stringify({ ...data.user, token: data.token }))
      window.dispatchEvent(new Event('binercraft-auth-changed'))
      navigate('/')
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'ورود انجام نشد. دوباره تلاش کنید.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="container mx-auto max-w-5xl px-4 py-10 sm:py-16">
      <motion.div initial={reduce ? false : { opacity: 0, scale: .98 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto grid overflow-hidden rounded-3xl border border-glass-border bg-glass-bg shadow-2xl md:grid-cols-2">
        <div className="hidden bg-primary-600 p-10 text-white md:flex md:flex-col md:justify-between">
          <div>
            <Icon />
            <h2 className="mt-8 text-4xl font-black">به BinerCraft برگرد.</h2>
            <p className="mt-4 leading-8 text-white/75">حساب تو، فروشگاه و تجربه بازی در یکجا.</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-4 text-sm">حساب شما با امنیت بهتر مدیریت می‌شود.</div>
        </div>

        <div className="p-6 sm:p-10">
          <span className="text-sm font-bold text-primary-600 dark:text-primary-400">WELCOME BACK</span>
          <h1 className="mt-2 text-3xl font-black">ورود به حساب</h1>
          <p className="mt-2 text-text-secondary">نام کاربری یا ایمیل و رمزت را وارد کن.</p>

          <a href={`${API_BASE_URL}/api/auth/discord`} className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl border border-glass-border bg-background/70 px-4 py-3.5 font-black transition hover:border-primary-500/50 hover:bg-primary-500/5">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true"><path d="M19.7 5.3A18.8 18.8 0 0 0 15 3.8l-.6 1.2a17.3 17.3 0 0 0-4.8 0L9 3.8a18.8 18.8 0 0 0-4.7 1.5C1.4 9.6.6 13.8 1 17.9a19 19 0 0 0 5.8 2.9l1.2-2a12 12 0 0 1-1.9-.9l.5-.4a13.6 13.6 0 0 0 10.8 0l.5.4a12 12 0 0 1-1.9.9l1.2 2a19 19 0 0 0 5.8-2.9c.5-4.8-.8-8.9-3.3-12.6ZM8.5 15.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z" /></svg>
            ادامه با Discord
          </a>
          <div className="my-6 flex items-center gap-3 text-xs font-semibold text-text-secondary"><span className="h-px flex-1 bg-glass-border" />یا ورود با رمز عبور<span className="h-px flex-1 bg-glass-border" /></div>

          <form onSubmit={submit} className="space-y-5">
            <label className="block">
              <span className="text-sm font-bold">نام کاربری یا ایمیل</span>
              <input value={identifier} onChange={e => setIdentifier(e.target.value)} required autoComplete="username" className="input-field mt-2 w-full" />
            </label>
            <label className="block">
              <span className="text-sm font-bold">رمز عبور</span>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" className="input-field mt-2 w-full" />
            </label>
            {error && <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}
            <button disabled={loading} className="w-full rounded-xl bg-primary-600 px-4 py-3.5 font-black text-white transition hover:bg-primary-700 disabled:opacity-50">{loading ? 'در حال ورود…' : 'ورود به حساب'}</button>
          </form>
          <p className="mt-6 text-sm text-text-secondary">حساب نداری؟ <Link to="/register" className="font-bold text-primary-600 dark:text-primary-400">ثبت‌نام کن</Link></p>
        </div>
      </motion.div>
    </main>
  )
}

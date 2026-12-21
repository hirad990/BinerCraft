import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getToken } from '../lib/auth.js'
import Icon from '../components/Icon.jsx'

export default function PaymentResultPage() {
  const [params] = useSearchParams()
  const status = params.get('status')
  const orderId = params.get('order') || ''
  const message = params.get('message') || ''
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(status === 'success')
  const [lookupError, setLookupError] = useState('')

  useEffect(() => {
    let active = true
    async function verifyDisplayedOrder() {
      if (status !== 'success' || !orderId) {
        setLoading(false)
        return
      }
      const token = getToken()
      if (!token) {
        setLookupError('برای تأیید سفارش، وارد همان حسابی شوید که خرید را انجام داده است.')
        setLoading(false)
        return
      }
      try {
        const response = await fetch('/api/orders', {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
        })
        const rows = await response.json().catch(() => [])
        if (!response.ok) throw new Error(rows.error || 'دریافت وضعیت سفارش انجام نشد.')
        const found = Array.isArray(rows) ? rows.find(item => String(item.id) === orderId) : null
        if (active) setOrder(found || null)
      } catch (error) {
        if (active) setLookupError(error.message || 'وضعیت سفارش قابل بررسی نیست.')
      } finally {
        if (active) setLoading(false)
      }
    }
    verifyDisplayedOrder()
    return () => { active = false }
  }, [status, orderId])

  const success = !!order
    && order.paymentProvider === 'zarinpal'
    && order.paymentStatus === 'verified'
    && order.status === 'paid'

  const pendingValidation = status === 'success' && !success && !lookupError && !loading

  return <main className="container mx-auto max-w-3xl px-4 py-16">
    <section className="bc-panel rounded-3xl p-7 text-center sm:p-10">
      <span className={'mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ' + (success ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-400/10 text-rose-300')}>
        <Icon name={success ? 'check' : loading ? 'clock' : 'alert-circle'} size={32}/>
      </span>
      <p className="mt-6 text-xs font-black tracking-[.2em] text-cyan-300">ZARINPAL SANDBOX</p>
      <h1 className="mt-3 text-3xl font-black text-white">
        {loading ? 'در حال بررسی وضعیت سفارش…' : success ? 'پرداخت آزمایشی تأیید شد' : pendingValidation ? 'سفارش هنوز تأیید نشده است' : 'پرداخت تکمیل نشد'}
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-sm leading-8 text-slate-400">
        {loading
          ? 'وضعیت سفارش از سرور BinerCraft دریافت می‌شود.'
          : success
            ? 'وضعیت پرداخت و شناسه سفارش از API سرور تأیید شد. محیط Sandbox وجه واقعی جابه‌جا نمی‌کند.'
            : lookupError || (pendingValidation
              ? 'صرفاً بازگشت مرورگر برای تأیید خرید کافی نیست. تا ثبت وضعیت تأییدشده در حساب شما، این سفارش پرداخت‌شده محسوب نمی‌شود.'
              : message || 'سفارش پرداخت‌شده ثبت نشده است. می‌توانید وضعیت سفارش را بررسی کنید یا دوباره تلاش کنید.')}
      </p>
      {orderId && <div className="mt-6 rounded-xl border border-white/10 bg-white/[.03] p-4"><span className="text-xs text-slate-500">شماره سفارش</span><strong className="mt-1 block break-all font-mono text-sm text-cyan-200">{orderId}</strong></div>}
      <div className="mt-8 flex flex-wrap justify-center gap-3"><Link to="/orders" className="bc-button">مشاهده سفارش‌ها</Link><Link to="/shop" className="bc-button-secondary">بازگشت به فروشگاه</Link></div>
    </section>
  </main>
}

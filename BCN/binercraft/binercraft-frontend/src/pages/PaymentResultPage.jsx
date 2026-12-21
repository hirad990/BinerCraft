import { Link, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon.jsx'

export default function PaymentResultPage() {
  const [params] = useSearchParams()
  const status = params.get('status')
  const orderId = params.get('order') || ''
  const message = params.get('message') || ''
  const success = status === 'success'

  return <main className="container mx-auto max-w-3xl px-4 py-16">
    <section className="bc-panel rounded-3xl p-7 text-center sm:p-10">
      <span className={'mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ' + (success ? 'bg-emerald-400/10 text-emerald-300' : 'bg-rose-400/10 text-rose-300')}>
        <Icon name={success ? 'check' : 'alert-circle'} size={32}/>
      </span>
      <p className="mt-6 text-xs font-black tracking-[.2em] text-cyan-300">ZARINPAL SANDBOX</p>
      <h1 className="mt-3 text-3xl font-black text-white">{success ? 'پرداخت آزمایشی تأیید شد' : 'پرداخت تکمیل نشد'}</h1>
      <p className="mx-auto mt-4 max-w-xl text-sm leading-8 text-slate-400">{success ? 'پاسخ تأیید از زرین‌پال دریافت شد و سفارش در حساب شما ثبت شده است. این محیط آزمایشی وجه واقعی جابه‌جا نمی‌کند.' : message || 'سفارش پرداخت‌شده ثبت نشده است. می‌توانید وضعیت سفارش را بررسی کنید یا دوباره تلاش کنید.'}</p>
      {orderId && <div className="mt-6 rounded-xl border border-white/10 bg-white/[.03] p-4"><span className="text-xs text-slate-500">شماره سفارش</span><strong className="mt-1 block break-all font-mono text-sm text-cyan-200">{orderId}</strong></div>}
      <div className="mt-8 flex flex-wrap justify-center gap-3"><Link to="/orders" className="bc-button">مشاهده سفارش‌ها</Link><Link to="/shop" className="bc-button-secondary">بازگشت به فروشگاه</Link></div>
    </section>
  </main>
}

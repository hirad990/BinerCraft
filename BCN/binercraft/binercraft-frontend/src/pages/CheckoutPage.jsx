import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import axios from 'axios'
import { useCart } from '../context/CartContext.jsx'
import Icon from '../components/Icon.jsx'

const money = (value) => `${Number(value || 0).toLocaleString('fa-IR')} تومان`

export default function CheckoutPage() {
  const { cart, getTotalPrice, clearCart } = useCart()
  const reduceMotion = useReducedMotion()
  const navigate = useNavigate()
  const [method, setMethod] = useState('zarinpal')
  const [discountCode, setDiscountCode] = useState('')
  const [discount, setDiscount] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const user = useMemo(() => { try { return JSON.parse(localStorage.getItem('user') || 'null') } catch { return null } }, [])
  const subtotal = getTotalPrice()
  const total = discount?.finalAmount ?? subtotal

  async function applyDiscount() {
    if (!discountCode.trim()) return
    setError(''); setDiscount(null)
    try { const { data } = await axios.post('/api/discounts/apply', { code: discountCode.trim(), amount: subtotal }); setDiscount(data) }
    catch (err) { setError(err.response?.data?.error || 'کد تخفیف معتبر نیست.') }
  }

  async function pay() {
    if (!user?.id) { navigate('/login'); return }
    if (!cart.length) return
    setBusy(true); setError(''); setSuccess('')
    try {
      const items = cart.map(item => ({ productId: item.productId || item.product?.id, quantity: item.quantity }))
      if (method === 'wallet') {
        const { data } = await axios.post('/api/checkout/wallet', { items, discountCode: discountCode.trim() })
        localStorage.setItem('user', JSON.stringify({ ...user, wallet: data.newBalance ?? data.balance }))
        await clearCart()
        setSuccess('پرداخت کیف پول موفق بود. سفارش ' + data.order.id + ' ثبت شد.')
      } else {
        const { data } = await axios.post('/api/payments/zarinpal/request', {
          items,
          discountCode: discountCode.trim(),
          email: user.email || '',
        })
        if (!data.paymentUrl) throw new Error('نشانی پرداخت از زرین‌پال دریافت نشد.')
        window.location.assign(data.paymentUrl)
      }
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'پرداخت انجام نشد.')
    } finally {
      setBusy(false)
    }
  }

  if (!cart.length && !success) return <div className="container mx-auto max-w-3xl px-4 py-12"><div className="glass-card text-center"><Icon name="cart" size={42} className="mx-auto text-cyan-300"/><h1 className="mt-4 text-2xl font-black">سبد خرید خالی است</h1><Link to="/shop" className="mt-6 inline-flex rounded-2xl bg-primary-600 px-5 py-3 font-bold text-white">بازگشت به فروشگاه</Link></div></div>

  return <div className="container mx-auto max-w-5xl px-4 py-10"><motion.div initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}><div className="mb-8"><span className="text-sm font-bold text-primary-600 dark:text-primary-400">SECURE CHECKOUT</span><h1 className="mt-2 text-4xl font-black">تکمیل سفارش</h1><p className="mt-2 text-text-secondary">پرداخت امن و ثبت سفارش BinerCraft</p></div>{error && <div role="alert" className="mb-5 rounded-2xl border border-red-500/20 bg-red-500/10 p-4 text-red-500">{error}</div>}{success && <div className="mb-5 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-emerald-600">{success}</div>}<div className="grid gap-6 lg:grid-cols-[1fr_360px]"><section className="glass-card"><h2 className="text-xl font-black">روش پرداخت</h2><div className="mt-5 grid gap-3 sm:grid-cols-2"><button type="button" onClick={() => setMethod('wallet')} className={`rounded-2xl border p-4 text-right transition ${method === 'wallet' ? 'border-primary-500 bg-primary-500/10' : 'border-glass-border'}`}><Icon name="wallet" size={25} className="text-cyan-300"/><strong className="mt-2 block">کیف پول BinerCraft</strong><span className="text-xs text-text-secondary">پرداخت فوری از موجودی حساب</span></button><button type="button" onClick={() => setMethod('zarinpal')} className={`rounded-2xl border p-4 text-right transition ${method === 'zarinpal' ? 'border-primary-500 bg-primary-500/10' : 'border-glass-border'}`}><Icon name="file" size={25} className="text-cyan-300"/><strong className="mt-2 block">زرین‌پال Sandbox</strong><span className="text-xs text-text-secondary">درگاه آزمایشی؛ بدون جابه‌جایی پول واقعی</span></button></div><p className="mt-4 rounded-xl border border-cyan-400/15 bg-cyan-400/[.06] px-4 py-3 text-xs leading-6 text-cyan-100">درگاه زرین‌پال در حالت Sandbox است. این محیط فقط برای تست جریان پرداخت و تأیید سفارش استفاده می‌شود.</p><div className="mt-6 flex gap-2"><input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} placeholder="کد تخفیف" className="input-field flex-1" /><button type="button" onClick={applyDiscount} className="rounded-2xl border border-glass-border px-5 font-bold hover:border-primary-500/40">اعمال</button></div><button type="button" onClick={pay} disabled={busy || !!success} className="mt-6 w-full rounded-2xl bg-primary-600 px-5 py-4 font-black text-white transition hover:bg-primary-700 disabled:opacity-60">{busy ? 'در حال پردازش…' : `پرداخت ${money(total)}`}</button></section><aside className="glass-card h-fit"><h2 className="text-xl font-black">خلاصه سفارش</h2><div className="mt-5 space-y-3">{cart.map((item) => <div key={item.id} className="flex justify-between gap-3 text-sm"><span className="truncate">{item.product?.name || 'محصول'} × {item.quantity}</span><strong>{money((item.product?.price || 0) * item.quantity)}</strong></div>)}</div><div className="my-5 border-t border-glass-border" /><div className="flex justify-between text-sm"><span>جمع</span><span>{money(subtotal)}</span></div>{discount && <div className="mt-2 flex justify-between text-sm text-emerald-600"><span>تخفیف</span><span>− {money(discount.discountAmount)}</span></div>}<div className="mt-4 flex justify-between text-xl font-black"><span>قابل پرداخت</span><span>{money(total)}</span></div></aside></div></motion.div></div>
}

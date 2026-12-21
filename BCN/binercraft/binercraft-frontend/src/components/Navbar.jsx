import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTheme } from '../context/ThemeContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import NotificationBell from './NotificationBell.jsx'
import Icon from './Icon.jsx'

const menuItems = [
  { title: 'خانه', path: '/' }, { title: 'فروشگاه', path: '/shop' },
  { title: 'لانچر', path: '/launcher' }, { title: 'وبلاگ', path: '/blog' },
  { title: 'قوانین', path: '/rules' }, { title: 'راهنما', path: '/guide' },
  { title: 'پشتیبانی', path: '/support' }, { title: 'عضویت تیم', path: '/apply' },
  { title: 'میز کار تیم', path: '/staff', staffOnly: true },
]

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const [user, setUser] = useState(null)
  const menuRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const { isDark, toggleTheme } = useTheme()
  const { getTotalItems } = useCart()
  const total = getTotalItems()
  const avatarUrl = useMemo(() => user?.avatar || `https://mc-heads.net/avatar/${encodeURIComponent(user?.username || 'BinerCraft')}/96`, [user])

  const readUser = () => {
    try { setUser(JSON.parse(localStorage.getItem('user') || 'null')) }
    catch { localStorage.removeItem('user'); setUser(null) }
  }
  useEffect(() => {
    readUser()
    const refresh = () => readUser()
    window.addEventListener('storage', refresh)
    window.addEventListener('binercraft-auth-changed', refresh)
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('binercraft-auth-changed', refresh) }
  }, [])
  useEffect(() => { setIsOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!isOpen) return undefined
    const outside = event => { if (menuRef.current && !menuRef.current.contains(event.target)) setIsOpen(false) }
    const escape = event => { if (event.key === 'Escape') setIsOpen(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); document.body.style.overflow = previous }
  }, [isOpen])
  const active = path => path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)
  const visibleMenuItems = menuItems.filter(item => !item.staffOnly || ['staff', 'admin'].includes(user?.role))
  const close = () => setIsOpen(false)
  const logout = () => { localStorage.removeItem('user'); localStorage.removeItem('token'); localStorage.removeItem('binercraft_admin_token'); window.dispatchEvent(new Event('binercraft-auth-changed')); setUser(null); close(); navigate('/') }
  const linkClass = (path, mobile = false) => `${mobile ? 'w-full px-4 py-3' : 'px-3 py-2'} rounded-xl text-sm font-semibold transition-colors ${active(path) ? 'bg-cyan-400/10 text-cyan-300' : 'text-text-secondary hover:bg-white/5 hover:text-white'}`

  return (
    <nav ref={menuRef} className="fixed inset-x-0 top-0 z-50 border-b border-cyan-300/10 bg-[#071321]/90 shadow-[0_8px_35px_rgba(0,0,0,.22)] backdrop-blur-2xl">
      <div className="container mx-auto px-4">
        <div className="flex min-h-[4.35rem] items-center justify-between gap-3">
          <Link to="/" onClick={close} className="group flex shrink-0 items-center gap-2" aria-label="BinerCraft">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 text-cyan-300"><Icon name="pickaxe" size={21}/></span>
            <span className="font-rubik text-xl font-black tracking-tight text-white">Biner<span className="text-cyan-300">Craft</span></span>
            <span className="hidden rounded-full border border-cyan-300/20 bg-cyan-300/5 px-2 py-0.5 text-[9px] font-bold tracking-widest text-cyan-200 sm:inline">NETWORK</span>
          </Link>
          <div className="hidden items-center gap-1 xl:flex">{visibleMenuItems.map(item => <Link key={item.path} to={item.path} className={linkClass(item.path)} aria-current={active(item.path) ? 'page' : undefined}>{item.title}</Link>)}</div>
          <div className="flex items-center gap-1 sm:gap-2">
            <div className="hidden sm:block"><NotificationBell/></div>
            <button type="button" onClick={toggleTheme} className="rounded-xl p-2.5 text-slate-300 transition hover:bg-white/5 hover:text-cyan-200" aria-label={isDark ? 'فعال کردن حالت روشن' : 'فعال کردن حالت تاریک'}><Icon name={isDark ? 'sun' : 'moon'} size={19}/></button>
            <Link to="/cart" onClick={close} className="relative rounded-xl p-2.5 text-slate-300 transition hover:bg-white/5 hover:text-cyan-200" aria-label="سبد خرید"><Icon name="cart" size={20}/>{total > 0 && <motion.span initial={reduceMotion ? false : { scale: 0 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-cyan-500 px-1 text-[10px] font-bold text-slate-950">{total}</motion.span>}</Link>
            <div className="hidden items-center gap-2 sm:flex">{user ? <><Link to="/profile" onClick={close} className="flex items-center gap-2 rounded-xl border border-white/5 px-2 py-1.5 transition hover:border-cyan-300/20 hover:bg-white/5"><img src={avatarUrl} onError={e => { e.currentTarget.src = '/avatar-fallback.svg' }} alt="پروفایل" className="h-8 w-8 rounded-lg border border-cyan-300/30 object-cover"/><span className="max-w-24 truncate text-sm font-semibold text-white">{user.displayName || user.username}</span></Link><button type="button" onClick={logout} className="rounded-lg px-2 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-400/10">خروج</button></> : <><Link to="/login" className="px-3 py-2 text-sm font-semibold text-cyan-200">ورود</Link><Link to="/register" className="rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/15 transition hover:bg-cyan-400">ثبت‌نام</Link></>}</div>
            <button type="button" onClick={() => setIsOpen(v => !v)} className="rounded-xl p-2.5 text-slate-200 transition hover:bg-white/5 xl:hidden" aria-label={isOpen ? 'بستن منو' : 'باز کردن منو'} aria-expanded={isOpen} aria-controls="mobile-navigation"><Icon name={isOpen ? 'close' : 'menu'} size={21}/></button>
          </div>
        </div>
      </div>
      <AnimatePresence initial={false}>{isOpen && <motion.div id="mobile-navigation" initial={reduceMotion ? false : { opacity: 0, height: 0 }} animate={reduceMotion ? {} : { opacity: 1, height: 'auto' }} exit={reduceMotion ? {} : { opacity: 0, height: 0 }} transition={{ duration: reduceMotion ? 0 : .22 }} className="overflow-y-auto border-t border-white/5 bg-[#081525]/[.98] backdrop-blur-2xl xl:hidden"><div className="container mx-auto space-y-2 px-4 py-4">{visibleMenuItems.map(item => <Link key={item.path} to={item.path} onClick={close} className={`block ${linkClass(item.path, true)}`}>{item.title}</Link>) }<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><div className="flex items-center gap-2"><NotificationBell/><span className="text-sm text-text-secondary">اعلان‌ها</span></div>{user ? <><Link to="/profile" onClick={close} className="text-sm font-bold text-cyan-200">حساب کاربری</Link><button type="button" onClick={logout} className="text-sm text-rose-300">خروج</button></> : <div className="flex gap-2"><Link to="/login" onClick={close} className="rounded-lg bg-white/5 px-4 py-2 text-sm font-semibold">ورود</Link><Link to="/register" onClick={close} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-bold text-slate-950">ثبت‌نام</Link></div>}</div></div></motion.div>}</AnimatePresence>
    </nav>
  )
}

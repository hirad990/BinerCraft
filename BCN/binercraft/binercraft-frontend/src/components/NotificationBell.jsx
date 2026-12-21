import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { getToken } from '../lib/auth.js'
import Icon from './Icon.jsx'

export default function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const containerRef = useRef(null)
  const reduceMotion = useReducedMotion()

  const fetchNotifications = async () => {
    const token = getToken()
    if (!token) { setNotifications([]); setUnreadCount(0); return }
    try {
      const response = await fetch('/api/notifications', { headers: { Authorization: `Bearer ${token}` } })
      if (!response.ok) return
      const items = await response.json()
      const list = Array.isArray(items) ? items : []
      setNotifications(list)
      setUnreadCount(list.filter(item => !item.read && !item.isRead).length)
    } catch { /* Notification requests are non-blocking. */ }
  }
  useEffect(() => {
    fetchNotifications()
    const interval = window.setInterval(fetchNotifications, 30000)
    const refresh = () => fetchNotifications()
    window.addEventListener('binercraft-auth-changed', refresh)
    return () => { window.clearInterval(interval); window.removeEventListener('binercraft-auth-changed', refresh) }
  }, [])
  useEffect(() => {
    if (!isOpen) return undefined
    const pointer = event => { if (!containerRef.current?.contains(event.target)) setIsOpen(false) }
    const key = event => { if (event.key === 'Escape') setIsOpen(false) }
    document.addEventListener('mousedown', pointer)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', pointer); document.removeEventListener('keydown', key) }
  }, [isOpen])

  const markAsRead = async id => {
    const token = getToken(); if (!token) return
    try { await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}` } }); await fetchNotifications() } catch { /* Keep the current menu state. */ }
  }
  const markAllAsRead = async () => {
    for (const item of notifications.filter(item => !item.read && !item.isRead)) await markAsRead(item.id)
  }

  return <div ref={containerRef} className="relative">
    <button type="button" onClick={() => setIsOpen(value => !value)} className="relative rounded-xl p-2.5 text-slate-300 transition hover:bg-white/5 hover:text-cyan-200" aria-label="اعلان‌ها" aria-expanded={isOpen}><Icon name="bell" size={20}/>{unreadCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-cyan-400 px-1 text-[10px] font-black text-slate-950">{unreadCount}</span>}</button>
    <AnimatePresence initial={false}>{isOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -8, scale: .98 }} animate={reduceMotion ? {} : { opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? {} : { opacity: 0, y: -8, scale: .98 }} transition={{ duration: reduceMotion ? 0 : .18 }} className="absolute left-0 z-50 mt-2 max-h-96 w-[min(21rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-cyan-300/15 bg-[#0a1c2e]/[.98] text-white shadow-2xl backdrop-blur-2xl">
      <div className="p-4"><div className="mb-4 flex items-center justify-between"><h3 className="font-black">اعلان‌ها</h3>{unreadCount > 0 && <button type="button" onClick={markAllAsRead} className="text-xs font-bold text-cyan-300 transition hover:text-cyan-200">خواندن همه</button>}</div>
        {notifications.length === 0 ? <div className="py-8 text-center text-sm text-slate-500"><Icon name="bell" size={24} className="mx-auto mb-2"/>اعلانی وجود ندارد</div> : <div className="space-y-2">{notifications.slice(0, 6).map(item => <button type="button" key={item.id} onClick={() => markAsRead(item.id)} className={`w-full rounded-xl border border-white/5 p-3 text-right transition hover:bg-white/5 ${item.read ? 'opacity-65' : 'bg-cyan-400/[.04]'}`}><div className="flex items-start gap-2"><Icon name="bell" size={16} className="mt-1 shrink-0 text-cyan-300"/><span className="min-w-0"><b className="block text-sm">{item.title || 'اعلان BinerCraft'}</b><span className="mt-1 block text-xs leading-6 text-slate-400">{item.message || ''}</span><small className="mt-1 block text-[10px] text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleDateString('fa-IR') : ''}</small></span></div></button>)}</div>}
        <Link to="/notifications" onClick={() => setIsOpen(false)} className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-cyan-300/10 py-2.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-300/5">همه اعلان‌ها <Icon name="arrow" size={14}/></Link>
      </div></motion.div>}</AnimatePresence>
  </div>
}

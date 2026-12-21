import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon.jsx'

const modes = [
  { title: 'SkyMine', text: 'پیشرفت مرحله‌به‌مرحله در دنیای شناور', icon: 'mountain', tone: 'from-sky-500/20 to-cyan-400/5' },
  { title: 'Survival', text: 'بقا، اقتصاد پویا و ساخت دنیای اختصاصی', icon: 'server', tone: 'from-blue-500/20 to-indigo-400/5' },
  { title: 'PracticePvP', text: 'تمرین مهارت و رقابت در میدان‌های اختصاصی', icon: 'gamepad', tone: 'from-cyan-500/20 to-blue-400/5' },
]

function MinecraftHeroArt() {
  return (
    <svg viewBox="0 0 620 500" role="img" aria-label="نمای گرافیکی دنیای مکعبی BinerCraft" className="h-full w-full">
      <defs>
        <linearGradient id="sky" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#0b3151"/><stop offset=".62" stopColor="#0b1d35"/><stop offset="1" stopColor="#061321"/></linearGradient>
        <linearGradient id="cyanBlock" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#38dafa"/><stop offset="1" stopColor="#087ca9"/></linearGradient>
        <linearGradient id="blueBlock" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#307bd4"/><stop offset="1" stopColor="#153f79"/></linearGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="16"/></filter>
      </defs>
      <rect width="620" height="500" rx="28" fill="url(#sky)"/>
      <circle cx="430" cy="130" r="110" fill="#0daed2" opacity=".13" filter="url(#glow)"/>
      <path d="M0 330 100 255 173 300 266 214 355 300 450 220 620 330V500H0Z" fill="#102c49"/>
      <path d="M0 380 95 317 180 362 280 280 364 365 462 292 620 390V500H0Z" fill="#0b233d"/>
      <path d="M0 430 100 380 180 415 285 350 384 430 488 370 620 438V500H0Z" fill="#07182a"/>
      <g opacity=".28" fill="#69d9ed"><path d="M90 108h10v10H90zM140 70h6v6h-6zM340 86h8v8h-8zM510 180h7v7h-7zM420 42h5v5h-5zM250 160h6v6h-6z"/></g>
      <g transform="translate(116 230)"><path d="M0 70 73 28l72 42-72 42Z" fill="#1c6c9b"/><path d="M0 70v83l73 43v-84Z" fill="#0c456e"/><path d="M145 70v83l-72 43v-84Z" fill="#0a365a"/><path d="m0 70 73-42 72 42-72 42Z" fill="url(#cyanBlock)"/><path d="m0 70 73 42v38L0 108Z" fill="#09678f"/><path d="m145 70-72 42v38l72-42Z" fill="#0b4b76"/></g>
      <g transform="translate(300 170)"><path d="M0 68 78 23l78 45-78 46Z" fill="#1d5f9a"/><path d="M0 68v96l78 45v-95Z" fill="#114b7d"/><path d="M156 68v96l-78 45v-95Z" fill="#0b355e"/><path d="m0 68 78-45 78 45-78 46Z" fill="url(#blueBlock)"/><path d="m0 68 78 46v48L0 117Z" fill="#1b5594"/><path d="m156 68-78 46v48l78-49Z" fill="#103e70"/></g>
      <g transform="translate(410 310) scale(.68)"><path d="M0 68 78 23l78 45-78 46Z" fill="#1d5f9a"/><path d="M0 68v96l78 45v-95Z" fill="#114b7d"/><path d="M156 68v96l-78 45v-95Z" fill="#0b355e"/><path d="m0 68 78-45 78 45-78 46Z" fill="url(#blueBlock)"/></g>
      <path d="M70 420h480" stroke="#28bfe0" strokeOpacity=".18"/>
    </svg>
  )
}

export default function HomePage() {
  const reduceMotion = useReducedMotion()
  return (
    <main className="relative overflow-hidden">
      <section className="relative isolate bc-minecraft-grid">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_14%_18%,rgba(17,190,225,.16),transparent_36%),radial-gradient(ellipse_at_88%_10%,rgba(37,99,235,.16),transparent_34%)]"/>
        <div className="container mx-auto grid min-h-[650px] items-center gap-12 px-4 py-20 lg:grid-cols-[1fr_.96fr]">
          <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
            <span className="bc-kicker mb-6"><span className="h-1.5 w-1.5 rounded-full bg-cyan-300"/> BINERCRAFT NETWORK</span>
            <h1 className="max-w-3xl text-5xl font-black leading-[1.3] tracking-tight text-white md:text-7xl">دنیای خودت را<br/><span className="bg-gradient-to-l from-cyan-200 via-sky-400 to-blue-500 bg-clip-text text-transparent">بساز و فتح کن.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-9 text-slate-300 md:text-lg">یک شبکه Minecraft با گیم‌مودهای متنوع، تجربه‌ای منسجم و ابزارهای اختصاصی برای بازیکنان؛ از ورود به سرور تا مدیریت حساب، پشتیبانی و خرید.</p>
            <div className="mt-9 flex flex-wrap gap-3"><Link to="/launcher" className="bc-button">ورود به سرور <Icon name="arrow" size={18}/></Link><Link to="/guide" className="bc-button-secondary">راهنمای شروع</Link></div>
            <div className="mt-12 grid max-w-xl grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div><strong className="text-2xl font-black text-white">24/7</strong><p className="mt-1 text-sm text-slate-400">دسترسی شبانه‌روزی</p></div>
              <div><strong className="text-2xl font-black text-white">3+</strong><p className="mt-1 text-sm text-slate-400">گیم‌مود اختصاصی</p></div>
              <div><strong className="text-2xl font-black text-white">ONE</strong><p className="mt-1 text-sm text-slate-400">حساب یکپارچه</p></div>
            </div>
          </motion.div>
          <motion.div initial={reduceMotion ? false : { opacity: 0, scale: .96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .65, delay: .08 }} className="relative mx-auto w-full max-w-[620px]">
            <div className="absolute -inset-8 -z-10 rounded-full bg-cyan-500/10 blur-3xl"/>
            <div className="overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-[#08192b] p-2 shadow-[0_35px_100px_rgba(0,0,0,.4)]"><MinecraftHeroArt/></div>
            <div className="absolute -bottom-5 right-5 flex items-center gap-3 rounded-2xl border border-cyan-300/15 bg-[#08192b]/95 px-4 py-3 shadow-xl backdrop-blur-xl"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300"><Icon name="server"/></span><span><b className="block text-sm text-white">Play.BinerCraft.iR</b><small className="text-xs text-slate-400">Minecraft Java Network</small></span></div>
          </motion.div>
        </div>
      </section>

      <section className="container mx-auto px-4 pb-24 pt-16"><div className="mb-8 flex items-end justify-between gap-4"><div><span className="text-xs font-black tracking-widest text-cyan-300">GAME MODES</span><h2 className="mt-2 text-3xl font-black text-white md:text-4xl">هر سبک بازی، یک ماجرا</h2></div><Link to="/guide" className="hidden text-sm font-bold text-cyan-300 md:block">راهنمای گیم‌مودها <span aria-hidden="true">←</span></Link></div>
        <div className="grid gap-5 md:grid-cols-3">{modes.map((mode, index) => <motion.article key={mode.title} initial={reduceMotion ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: index * .07 }} className="group relative overflow-hidden rounded-2xl border border-cyan-300/10 bg-[#0a1a2d] p-6 transition hover:-translate-y-1 hover:border-cyan-300/30"><div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${mode.tone} opacity-75`}/><div className="relative"><span className="bc-icon-box"><Icon name={mode.icon} size={24}/></span><h3 className="mt-8 text-2xl font-black text-white">{mode.title}</h3><p className="mt-2 leading-7 text-slate-400">{mode.text}</p><Link to="/launcher" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-cyan-300">اطلاعات بیشتر <Icon name="arrow" size={16}/></Link></div></motion.article>)}</div>
      </section>

      <section className="container mx-auto px-4 pb-24"><div className="relative overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-gradient-to-l from-[#0d3551] via-[#0a223a] to-[#091827] p-8 md:p-12"><div className="pointer-events-none absolute -left-16 -top-24 h-64 w-64 rounded-full bg-cyan-400/10 blur-3xl"/><div className="relative flex flex-col items-start justify-between gap-7 md:flex-row md:items-center"><div><span className="text-xs font-black tracking-widest text-cyan-300">JOIN THE NETWORK</span><h2 className="mt-3 text-2xl font-black text-white md:text-3xl">حساب BinerCraft خودت را بساز.</h2><p className="mt-3 max-w-2xl leading-8 text-slate-300">پروفایل، اعلان‌ها، سفارش‌ها و پشتیبانی را از یک داشبورد مدیریت کن.</p></div><Link to="/register" className="bc-button shrink-0">ساخت حساب <Icon name="arrow" size={18}/></Link></div></div></section>
    </main>
  )
}

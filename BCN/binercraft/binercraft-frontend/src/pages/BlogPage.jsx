import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { readStoredUser, refreshAuth } from '../lib/auth.js'

const Icon = ({ name, size = 20 }) => {
  const paths = {
    article: <><path d="M5 4h14v16H5z" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></>,
    tag: <><path d="M20 13 13 20 4 11V4h7l9 9Z" /><path d="M8 8h.01" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    close: <><path d="M6 6l12 12M18 6 6 18" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    spark: <><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
    filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.article}</svg>
}

const readTime = (post) => {
  const text = String(post?.content || post?.summary || '')
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return Math.max(1, Math.ceil(words / 220))
}

const dateValue = (post) => {
  const value = Date.parse(post?.createdAt || post?.date || '')
  return Number.isFinite(value) ? value : 0
}

const formatDate = (post) => {
  const raw = post?.date || post?.createdAt
  if (!raw) return 'بدون تاریخ'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return String(raw)
  return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}

function PostCard({ post, index, reduceMotion }) {
  return (
    <motion.article
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: reduceMotion ? 0 : Math.min(index * 0.035, 0.2) }}
      className="group overflow-hidden rounded-3xl border border-glass-border bg-glass-bg/60 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary-500/30 hover:shadow-xl"
    >
      <Link to={'/blog/' + post.id} className="block">
        <div className="relative h-48 overflow-hidden bg-gradient-to-br from-primary-600/20 via-background to-purple-600/20">
          {post.image ? (
            <img src={post.image} alt={post.title || 'تصویر مطلب'} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          ) : (
            <div className="flex h-full items-center justify-center text-primary-500/70"><Icon name="article" size={48} /></div>
          )}
          {post.category && <span className="absolute right-4 top-4 rounded-full border border-white/15 bg-slate-950/65 px-3 py-1 text-xs font-bold text-white backdrop-blur">{post.category}</span>}
        </div>
      </Link>
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary">
          <span className="inline-flex items-center gap-1.5"><Icon name="calendar" size={14} />{formatDate(post)}</span>
          <span className="inline-flex items-center gap-1.5"><Icon name="clock" size={14} />{readTime(post)} دقیقه مطالعه</span>
        </div>
        <h3 className="text-lg font-black leading-8 transition group-hover:text-primary-500">
          <Link to={'/blog/' + post.id}>{post.title || 'بدون عنوان'}</Link>
        </h3>
        <p className="mt-2 line-clamp-3 min-h-[5.25rem] text-sm leading-7 text-text-secondary">
          {post.summary || post.content || 'برای مطالعه جزئیات این مطلب وارد صفحه آن شوید.'}
        </p>
        <div className="mt-5 flex items-center justify-between border-t border-glass-border pt-4">
          <span className="max-w-[60%] truncate text-xs font-semibold text-text-secondary">{post.author ? <Link to={'/profile/' + encodeURIComponent(post.author)} className="transition hover:text-primary-500">{post.author}</Link> : 'تیم BinerCraft'}</span>
          <Link to={'/blog/' + post.id} className="inline-flex items-center gap-2 text-sm font-black text-primary-600 dark:text-primary-400">مطالعه مطلب <Icon name="arrow" size={16} /></Link>
        </div>
      </div>
    </motion.article>
  )
}

export default function BlogPage() {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [authLoading, setAuthLoading] = useState(true)
  const [user, setUser] = useState(() => readStoredUser())
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [form, setForm] = useState({ title: '', summary: '', content: '', category: 'مطالب کاربران', image: '' })
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('همه')
  const [sort, setSort] = useState('newest')
  const [visibleCount, setVisibleCount] = useState(9)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    let alive = true
    refreshAuth()
      .then((current) => { if (alive) setUser(current) })
      .catch(() => { if (alive) setUser(readStoredUser()) })
      .finally(() => { if (alive) setAuthLoading(false) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError('')
    fetch('/api/blog', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}))
          throw new Error(payload.error || 'دریافت مطالب بلاگ ناموفق بود.')
        }
        return response.json()
      })
      .then((data) => {
        if (alive) setPosts(Array.isArray(data) ? data : Array.isArray(data?.posts) ? data.posts : [])
      })
      .catch((error) => {
        if (alive) {
          setPosts([])
          setLoadError(error.message || 'ارتباط با سرویس بلاگ برقرار نشد.')
        }
      })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const categories = useMemo(() => {
    const values = posts.map((post) => String(post.category || '').trim()).filter(Boolean)
    return ['همه', ...Array.from(new Set(values)).sort((a, b) => a.localeCompare(b, 'fa'))]
  }, [posts])

  const filteredPosts = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('fa')
    const result = posts.filter((post) => {
      const matchesCategory = category === 'همه' || String(post.category || '') === category
      const searchable = [post.title, post.summary, post.content, post.category, post.author].join(' ').toLocaleLowerCase('fa')
      return matchesCategory && (!needle || searchable.includes(needle))
    })
    return result.sort((a, b) => sort === 'oldest' ? dateValue(a) - dateValue(b) : dateValue(b) - dateValue(a))
  }, [posts, query, category, sort])

  const featuredPost = filteredPosts[0] || null
  const visiblePosts = filteredPosts.slice(1, visibleCount + 1)

  const publish = async (event) => {
    event.preventDefault()
    if (!user?.token) {
      setMessage({ type: 'error', text: 'جلسه ورود شما معتبر نیست؛ دوباره وارد شوید.' })
      return
    }
    if (!form.title.trim() || !form.content.trim()) {
      setMessage({ type: 'error', text: 'عنوان و متن مطلب را وارد کنید.' })
      return
    }
    setBusy(true)
    setMessage({ type: '', text: '' })
    try {
      const response = await fetch('/api/blog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + user.token },
        body: JSON.stringify({ ...form, title: form.title.trim(), summary: form.summary.trim(), content: form.content.trim(), category: form.category.trim() || 'مطالب کاربران' }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'انتشار مطلب انجام نشد.')
      setPosts((current) => [data, ...current])
      setForm({ title: '', summary: '', content: '', category: 'مطالب کاربران', image: '' })
      setOpen(false)
      setCategory('همه')
      setQuery('')
      setSort('newest')
      setVisibleCount(9)
      setMessage({ type: 'ok', text: 'مطلب شما با موفقیت منتشر شد.' })
    } catch (error) {
      setMessage({ type: 'error', text: error.message || 'انتشار مطلب انجام نشد.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="container mx-auto max-w-7xl px-4 py-8 sm:py-12">
      <motion.header initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="relative mb-8 overflow-hidden rounded-[2rem] border border-glass-border bg-gradient-to-br from-primary-600/15 via-glass-bg to-purple-600/10 px-6 py-10 text-center sm:px-10 sm:py-14">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-primary-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-purple-500/10 blur-3xl" />
        <div className="relative">
          <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-primary-500/20 bg-primary-500/10 px-4 py-2 text-sm font-bold text-primary-600 dark:text-primary-400"><Icon name="spark" size={17} /> مجله جامعه BinerCraft</div>
          <h1 className="text-4xl font-black tracking-tight sm:text-6xl">روایت دنیای BinerCraft</h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-8 text-text-secondary sm:text-base">از خبرهای شبکه و رویدادهای جامعه تا راهنماها، تجربه‌ها و آموزش‌هایی که بازی را جذاب‌تر می‌کنند.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3 text-xs font-bold">
            <span className="rounded-full border border-glass-border bg-background/50 px-4 py-2">{posts.length.toLocaleString('fa-IR')} مطلب منتشرشده</span>
            <span className="rounded-full border border-glass-border bg-background/50 px-4 py-2">{Math.max(0, categories.length - 1).toLocaleString('fa-IR')} دسته‌بندی</span>
            <span className="rounded-full border border-glass-border bg-background/50 px-4 py-2">محتوای جامعه و تیم</span>
          </div>
        </div>
      </motion.header>

      <section className="mb-8 rounded-3xl border border-glass-border bg-glass-bg/55 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-xl font-black">صدای جامعه باش</h2>
            <p className="mt-1 text-sm leading-7 text-text-secondary">تجربه، آموزش یا خبرت را با بازیکنان BinerCraft به اشتراک بگذار.</p>
          </div>
          {authLoading ? (
            <div className="h-11 w-36 animate-pulse rounded-xl bg-glass-bg" />
          ) : user?.token ? (
            <button type="button" onClick={() => { setOpen((value) => !value); setMessage({ type: '', text: '' }) }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-5 py-3 font-black text-white transition hover:bg-primary-700">
              <Icon name={open ? 'close' : 'send'} size={18} />{open ? 'بستن فرم' : 'انتشار مطلب'}
            </button>
          ) : (
            <Link to="/login" className="rounded-xl border border-glass-border px-5 py-3 text-center font-black transition hover:border-primary-500/40">ورود برای انتشار</Link>
          )}
        </div>
      </section>

      {message.text && <div role="status" className={'mb-6 rounded-2xl border p-4 text-sm font-bold ' + (message.type === 'ok' ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600' : 'border-red-500/20 bg-red-500/10 text-red-500')}>{message.text}</div>}

      {open && user?.token && (
        <form onSubmit={publish} className="mb-8 space-y-5 rounded-3xl border border-primary-500/20 bg-glass-bg/60 p-5 shadow-lg sm:p-7">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-black">مطلب تازه</h2><p className="mt-1 text-sm text-text-secondary">عنوان دقیق و متن مفید، مطلبت را خواندنی‌تر می‌کند.</p></div><span className="rounded-full bg-primary-500/10 px-3 py-1 text-xs font-bold text-primary-500">نویسندگی جامعه</span></div>
          <div className="grid gap-5 md:grid-cols-2">
            <label><span className="mb-2 block text-sm font-bold">عنوان مطلب</span><input required maxLength={180} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="w-full rounded-xl border border-glass-border bg-background px-4 py-3 outline-none focus:border-primary-500" placeholder="عنوان جذاب و روشن" /></label>
            <label><span className="mb-2 block text-sm font-bold">دسته‌بندی</span><input maxLength={60} value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className="w-full rounded-xl border border-glass-border bg-background px-4 py-3 outline-none focus:border-primary-500" /></label>
          </div>
          <label className="block"><span className="mb-2 block text-sm font-bold">خلاصه مطلب</span><textarea maxLength={500} rows="3" value={form.summary} onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))} className="w-full rounded-xl border border-glass-border bg-background px-4 py-3 outline-none focus:border-primary-500" placeholder="در چند جمله بگو خواننده قرار است چه چیزی یاد بگیرد..." /></label>
          <label className="block"><span className="mb-2 block text-sm font-bold">متن مطلب</span><textarea required minLength={20} rows="9" value={form.content} onChange={(event) => setForm((current) => ({ ...current, content: event.target.value }))} className="w-full rounded-xl border border-glass-border bg-background px-4 py-3 leading-8 outline-none focus:border-primary-500" placeholder="متن کامل مطلب را بنویس..." /></label>
          <label className="block"><span className="mb-2 block text-sm font-bold">آدرس تصویر (اختیاری)</span><input value={form.image} onChange={(event) => setForm((current) => ({ ...current, image: event.target.value }))} className="w-full rounded-xl border border-glass-border bg-background px-4 py-3 outline-none focus:border-primary-500" placeholder="https://..." /></label>
          <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-60"><Icon name="send" size={18} />{busy ? 'در حال انتشار…' : 'انتشار مطلب'}</button><span className="text-xs text-text-secondary">پس از انتشار، مطلب در فهرست عمومی نمایش داده می‌شود.</span></div>
        </form>
      )}

      <section aria-label="جست‌وجو و فیلتر مطالب" className="mb-7 rounded-3xl border border-glass-border bg-glass-bg/55 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_210px]">
          <label className="relative block">
            <span className="sr-only">جست‌وجو در مطالب</span>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(9) }} placeholder="جست‌وجو در عنوان، متن، نویسنده یا دسته‌بندی..." className="w-full rounded-xl border border-glass-border bg-background py-3 pl-4 pr-11 outline-none transition focus:border-primary-500" />
            <span className="pointer-events-none absolute right-4 top-3.5 text-text-secondary"><Icon name="search" size={18} /></span>
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-glass-border bg-background px-3">
            <span className="text-text-secondary"><Icon name="filter" size={18} /></span>
            <span className="sr-only">مرتب‌سازی مطالب</span>
            <select value={sort} onChange={(event) => { setSort(event.target.value); setVisibleCount(9) }} className="w-full bg-transparent py-3 text-sm font-bold outline-none">
              <option value="newest">جدیدترین مطالب</option>
              <option value="oldest">قدیمی‌ترین مطالب</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((item) => (
            <button key={item} type="button" onClick={() => { setCategory(item); setVisibleCount(9) }} aria-pressed={category === item} className={'rounded-full border px-4 py-2 text-xs font-bold transition ' + (category === item ? 'border-primary-500 bg-primary-600 text-white' : 'border-glass-border bg-background/60 text-text-secondary hover:border-primary-500/40 hover:text-primary-500')}>{item}</button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-[26rem] animate-pulse rounded-3xl border border-glass-border bg-glass-bg/55" />)}</div>
      ) : loadError ? (
        <div role="alert" className="rounded-3xl border border-red-500/20 bg-red-500/5 p-8 text-center"><Icon name="article" size={36} /><h2 className="mt-3 text-xl font-black">بارگذاری بلاگ انجام نشد</h2><p className="mt-2 text-sm text-text-secondary">{loadError}</p><button type="button" onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-primary-600 px-5 py-3 font-bold text-white">تلاش دوباره</button></div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-glass-border p-12 text-center">
          <Icon name="search" size={40} />
          <h2 className="mt-4 text-xl font-black">{posts.length ? 'مطلبی با این فیلتر پیدا نشد' : 'هنوز مطلبی منتشر نشده است'}</h2>
          <p className="mt-2 text-sm text-text-secondary">{posts.length ? 'عبارت جست‌وجو یا دسته‌بندی را تغییر بده.' : 'اولین مطلب جامعه BinerCraft را منتشر کن.'}</p>
          {posts.length > 0 && <button type="button" onClick={() => { setQuery(''); setCategory('همه'); setSort('newest') }} className="mt-5 font-bold text-primary-500">پاک کردن فیلترها</button>}
        </div>
      ) : (
        <>
          {featuredPost && (
            <section className="mb-8">
              <div className="mb-3 flex items-center gap-2 text-sm font-black text-primary-600 dark:text-primary-400"><Icon name="spark" size={17} /> مطلب منتخب</div>
              <article className="overflow-hidden rounded-[2rem] border border-glass-border bg-glass-bg/60 shadow-lg">
                <div className="grid md:grid-cols-2">
                  <Link to={'/blog/' + featuredPost.id} className="relative min-h-[16rem] overflow-hidden bg-gradient-to-br from-primary-600/20 via-background to-purple-600/20 md:min-h-[22rem]">
                    {featuredPost.image ? <img src={featuredPost.image} alt={featuredPost.title || 'تصویر مطلب منتخب'} loading="eager" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-700 hover:scale-105" /> : <div className="flex h-full min-h-[16rem] items-center justify-center text-primary-500/70"><Icon name="article" size={64} /></div>}
                  </Link>
                  <div className="flex flex-col justify-center p-6 sm:p-9">
                    <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-text-secondary"><span className="rounded-full bg-primary-500/10 px-3 py-1 text-primary-500">{featuredPost.category || 'جامعه'}</span><span>{formatDate(featuredPost)}</span><span>{readTime(featuredPost)} دقیقه مطالعه</span></div>
                    <h2 className="mt-5 text-2xl font-black leading-[1.7] sm:text-3xl"><Link to={'/blog/' + featuredPost.id} className="hover:text-primary-500">{featuredPost.title || 'بدون عنوان'}</Link></h2>
                    <p className="mt-4 line-clamp-4 text-sm leading-8 text-text-secondary">{featuredPost.summary || featuredPost.content || 'برای آشنایی با جزئیات این مطلب ادامه دهید.'}</p>
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><span className="text-xs font-bold text-text-secondary">نویسنده: {featuredPost.author || 'تیم BinerCraft'}</span><Link to={'/blog/' + featuredPost.id} className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-3 text-sm font-black text-white transition hover:bg-primary-700">خواندن مطلب <Icon name="arrow" size={17} /></Link></div>
                  </div>
                </div>
              </article>
            </section>
          )}

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black">بیشتر بخوانید</h2>
            <span className="text-xs text-text-secondary">{filteredPosts.length.toLocaleString('fa-IR')} نتیجه</span>
          </div>
          {visiblePosts.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {visiblePosts.map((post, index) => <PostCard key={post.id} post={post} index={index} reduceMotion={reduceMotion} />)}
            </div>
          ) : (
            <div className="rounded-2xl border border-glass-border p-7 text-center text-sm text-text-secondary">برای این فیلتر، مطلب دیگری وجود ندارد.</div>
          )}
          {filteredPosts.length > visibleCount + 1 && (
            <div className="mt-8 text-center">
              <button type="button" onClick={() => setVisibleCount((count) => count + 9)} className="rounded-xl border border-glass-border px-6 py-3 font-black transition hover:border-primary-500/50 hover:text-primary-500">نمایش مطالب بیشتر</button>
            </div>
          )}
        </>
      )}
    </main>
  )
}

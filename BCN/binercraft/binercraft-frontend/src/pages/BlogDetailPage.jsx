import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import ReactMarkdown from 'react-markdown'

const Icon = ({ name, size = 20 }) => {
  const paths = {
    back: <><path d="M19 12H5" /><path d="m11 18-6-6 6-6" /></>,
    calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.article}</svg>
}

const formatDate = (post) => {
  const raw = post?.date || post?.createdAt
  if (!raw) return 'بدون تاریخ'
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? String(raw) : new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}

const estimateReadTime = (post) => {
  const text = String(post?.content || post?.summary || '').trim()
  return Math.max(1, Math.ceil((text ? text.split(/\s+/).length : 0) / 220))
}

export default function BlogDetailPage() {
  const { id } = useParams()
  const [post, setPost] = useState(null)
  const [allPosts, setAllPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [progress, setProgress] = useState(0)
  const [copied, setCopied] = useState(false)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError('')
    fetch('/api/blog', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}))
          throw new Error(payload.error || 'دریافت مطلب ناموفق بود.')
        }
        return response.json()
      })
      .then((data) => {
        const items = Array.isArray(data) ? data : Array.isArray(data?.posts) ? data.posts : []
        if (!alive) return
        setAllPosts(items)
        setPost(items.find((item) => String(item.id) === String(id)) || null)
      })
      .catch((error) => {
        if (alive) {
          setPost(null)
          setLoadError(error.message || 'ارتباط با سرویس بلاگ برقرار نشد.')
        }
      })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [id])

  useEffect(() => {
    const updateProgress = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight
      setProgress(scrollable > 0 ? Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100)) : 0)
    }
    updateProgress()
    window.addEventListener('scroll', updateProgress, { passive: true })
    window.addEventListener('resize', updateProgress)
    return () => {
      window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('resize', updateProgress)
    }
  }, [id, loading])

  const relatedPosts = useMemo(() => {
    if (!post) return []
    return allPosts.filter((item) => String(item.id) !== String(post.id) && item.category && item.category === post.category).slice(0, 3)
  }, [allPosts, post])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2200)
    } catch {
      setCopied(false)
    }
  }

  if (loading) return <main className="container mx-auto max-w-5xl px-4 py-14"><div className="h-[30rem] animate-pulse rounded-3xl bg-glass-bg/50" /></main>

  if (!post) return (
    <main className="container mx-auto max-w-3xl px-4 py-20 text-center">
      <h1 className="text-3xl font-black">{loadError ? 'بارگذاری مطلب ناموفق بود' : 'مطلب پیدا نشد'}</h1>
      {loadError && <p className="mt-3 text-sm text-text-secondary">{loadError}</p>}
      <Link to="/blog" className="mt-5 inline-flex items-center gap-2 font-bold text-primary-500"><Icon name="back" /> بازگشت به وبلاگ</Link>
    </main>
  )

  return (
    <main className="container mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <div className="fixed left-0 right-0 top-0 z-[60] h-1 bg-primary-500/10"><div className="h-full bg-primary-500 transition-[width] duration-100" style={{ width: progress + '%' }} /></div>
      <Link to="/blog" className="mb-7 inline-flex items-center gap-2 rounded-full border border-glass-border px-4 py-2 text-sm font-bold text-primary-500 transition hover:border-primary-500/40"><Icon name="back" /> همه مطالب</Link>

      <motion.article initial={reduceMotion ? false : { opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-[2rem] border border-glass-border bg-glass-bg/60 shadow-xl">
        {post.image ? (
          <div className="relative max-h-[32rem] overflow-hidden bg-background">
            <img src={post.image} alt={post.title || 'تصویر مطلب'} loading="eager" decoding="async" className="max-h-[32rem] w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
            {post.category && <span className="absolute bottom-5 right-5 rounded-full border border-white/20 bg-slate-950/60 px-4 py-2 text-xs font-bold text-white backdrop-blur">{post.category}</span>}
          </div>
        ) : (
          <div className="flex h-48 items-center justify-center bg-gradient-to-br from-primary-600/20 via-background to-purple-600/20 sm:h-64"><span className="text-5xl font-black text-primary-500/50">BC</span></div>
        )}

        <div className="p-6 sm:p-10 lg:p-12">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs font-semibold text-text-secondary">
            <span className="inline-flex items-center gap-2"><Icon name="calendar" size={16} />{formatDate(post)}</span>
            <span className="inline-flex items-center gap-2"><Icon name="clock" size={16} />{estimateReadTime(post)} دقیقه مطالعه</span>
            <span>نویسنده: {post.author ? <Link to={'/profile/' + encodeURIComponent(post.author)} className="font-bold text-primary-500 transition hover:underline">{post.author}</Link> : 'تیم BinerCraft'}</span>
          </div>
          <h1 className="mt-6 text-3xl font-black leading-[1.65] tracking-tight sm:text-5xl">{post.title}</h1>
          {post.summary && <p className="mt-6 border-r-2 border-primary-500 pr-5 text-base leading-9 text-text-secondary sm:text-lg">{post.summary}</p>}

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-y border-glass-border py-4">
            <span className="text-xs text-text-secondary">مجله و جامعه BinerCraft</span>
            <button type="button" onClick={copyLink} className="inline-flex items-center gap-2 rounded-xl border border-glass-border px-4 py-2 text-sm font-bold transition hover:border-primary-500/40 hover:text-primary-500"><Icon name="copy" size={16} />{copied ? 'لینک کپی شد' : 'کپی لینک مطلب'}</button>
          </div>

          <div className="prose prose-slate mt-9 max-w-none break-words dark:prose-invert prose-headings:font-black prose-headings:leading-relaxed prose-p:leading-9 prose-li:leading-8 prose-a:text-primary-500 prose-img:rounded-2xl prose-pre:overflow-x-auto prose-blockquote:border-primary-500">
            <ReactMarkdown>{post.content || post.summary || ''}</ReactMarkdown>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-glass-border bg-background/40 p-5">
            <div><p className="text-xs text-text-secondary">نویسنده</p><strong className="mt-1 block">{post.author || 'تیم BinerCraft'}</strong></div>
            <Link to="/blog" className="inline-flex items-center gap-2 font-bold text-primary-500">مطالب بیشتر <Icon name="arrow" size={17} /></Link>
          </div>
        </div>
      </motion.article>

      {relatedPosts.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-5 text-2xl font-black">مطالب مرتبط</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {relatedPosts.map((item) => (
              <Link key={item.id} to={'/blog/' + item.id} className="group rounded-2xl border border-glass-border bg-glass-bg/55 p-5 transition hover:-translate-y-1 hover:border-primary-500/40">
                <span className="text-xs font-bold text-primary-500">{item.category}</span>
                <h3 className="mt-3 line-clamp-2 font-black leading-8 group-hover:text-primary-500">{item.title}</h3>
                <p className="mt-2 line-clamp-2 text-xs leading-6 text-text-secondary">{item.summary || item.content}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

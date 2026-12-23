import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'

const fallbackAvatar = '/avatar-fallback.svg'
const roleLabels = {
  support: 'پشتیبانی',
  moderator: 'ناظر',
  builder: 'بیلدر',
  developer: 'توسعه‌دهنده',
  designer: 'طراح',
  content_creator: 'تولیدکننده محتوا',
}

const formatDate = value => {
  if (!value) return 'بدون تاریخ'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return String(value)
  return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(parsed)
}

const roleLabel = user => {
  if (user?.role === 'admin') return 'مدیر BinerCraft'
  if (user?.role === 'staff') return roleLabels[user.staffRole] || 'عضو تیم BinerCraft'
  return 'عضو BinerCraft'
}

function ProfileIcon({ name, size = 20 }) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4 3.4-6 8-6s7.3 2 8 6" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="14" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" /></>,
    file: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    calendar: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M8 3v4M16 3v4M4 10h16" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.user}</svg>
}

function PostCard({ post }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-glass-border bg-glass-bg/55 transition duration-200 hover:-translate-y-1 hover:border-cyan-300/30 hover:shadow-xl">
      {post.image ? (
        <div className="h-44 overflow-hidden bg-background">
          <img src={post.image} alt={post.title || 'تصویر مطلب'} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" onError={event => { event.currentTarget.style.display = 'none' }} />
        </div>
      ) : (
        <div className="flex h-36 items-center justify-center bg-gradient-to-br from-cyan-500/15 via-primary-500/10 to-violet-500/15">
          <span className="font-rubik text-4xl font-black tracking-tight text-primary-500/50">BC</span>
        </div>
      )}
      <div className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-text-secondary">
          <span className="rounded-full border border-primary-500/20 bg-primary-500/5 px-3 py-1 text-primary-500">{post.category || 'مطالب کاربران'}</span>
          <span className="inline-flex items-center gap-1"><ProfileIcon name="calendar" size={14} />{formatDate(post.date || post.createdAt)}</span>
        </div>
        <h3 className="mt-4 line-clamp-2 text-lg font-black leading-8 transition group-hover:text-primary-500">
          <Link to={'/blog/' + post.id}>{post.title || 'بدون عنوان'}</Link>
        </h3>
        <p className="mt-2 line-clamp-3 min-h-[4.5rem] break-words text-sm leading-7 text-text-secondary">{post.summary || post.content || 'برای مطالعه جزئیات این مطلب وارد صفحه آن شوید.'}</p>
        <div className="mt-4 flex items-center justify-between border-t border-glass-border pt-4">
          <span className="text-xs font-semibold text-text-secondary">{post.likes ? post.likes.toLocaleString('fa-IR') + ' پسند' : 'مطلب منتشرشده'}</span>
          <Link to={'/blog/' + post.id} className="inline-flex items-center gap-2 text-sm font-black text-primary-500">مطالعه مطلب <ProfileIcon name="arrow" size={16} /></Link>
        </div>
      </div>
    </article>
  )
}

export default function PublicProfilePage() {
  const { user: username } = useParams()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    setProfile(null)

    fetch('/api/users/' + encodeURIComponent(username || '') + '/profile', { cache: 'no-store' })
      .then(async response => {
        const payload = await response.json().catch(() => ({}))
        if (!response.ok) {
          if (response.status === 404) throw new Error('این کاربر پیدا نشد.')
          throw new Error(payload.error || 'دریافت پروفایل با مشکل روبه‌رو شد.')
        }
        if (!payload?.user) throw new Error('اطلاعات پروفایل معتبر نیست.')
        return payload
      })
      .then(payload => { if (alive) setProfile(payload) })
      .catch(requestError => { if (alive) setError(requestError.message || 'ارتباط با سرور برقرار نشد.') })
      .finally(() => { if (alive) setLoading(false) })

    return () => { alive = false }
  }, [username])

  const user = profile?.user
  const posts = Array.isArray(profile?.posts) ? profile.posts : []
  const avatar = useMemo(() => user?.avatar || (user?.username ? 'https://mc-heads.net/avatar/' + encodeURIComponent(user.username) + '/180' : fallbackAvatar), [user])

  if (loading) {
    return <main className="container mx-auto max-w-6xl px-4 py-10"><div className="h-[440px] animate-pulse rounded-[2rem] border border-glass-border bg-glass-bg/50" /><div className="mt-6 grid gap-4 md:grid-cols-3"><div className="h-32 animate-pulse rounded-2xl bg-glass-bg/50" /><div className="h-32 animate-pulse rounded-2xl bg-glass-bg/50" /><div className="h-32 animate-pulse rounded-2xl bg-glass-bg/50" /></div></main>
  }

  if (error || !user) {
    return <main className="container mx-auto max-w-3xl px-4 py-20 text-center"><section className="rounded-[2rem] border border-glass-border bg-glass-bg/60 p-8 sm:p-12"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-400"><ProfileIcon name="user" size={26} /></span><h1 className="mt-5 text-2xl font-black">پروفایل در دسترس نیست</h1><p className="mt-3 text-sm text-text-secondary">{error || 'کاربر موردنظر وجود ندارد.'}</p><Link to="/blog" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 font-bold text-white transition hover:bg-primary-500">بازگشت به وبلاگ <ProfileIcon name="arrow" size={17} /></Link></section></main>
  }

  return (
    <main className="container mx-auto max-w-6xl px-4 py-7 sm:py-10">
      <section className="relative overflow-hidden rounded-[2rem] border border-cyan-300/15 bg-[#071827] shadow-2xl shadow-cyan-950/10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(34,211,238,.18),transparent_35%),radial-gradient(circle_at_85%_85%,rgba(59,130,246,.16),transparent_35%)]" />
        <div className="absolute -left-20 -top-24 h-72 w-72 rounded-full border border-cyan-300/10" />
        <div className="absolute -left-8 -top-12 h-48 w-48 rounded-full border border-cyan-300/10" />
        <div className="relative flex flex-col gap-6 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-9">
          <div className="flex min-w-0 items-center gap-5">
            <img src={avatar} onError={event => { event.currentTarget.src = fallbackAvatar }} alt={'آواتار ' + user.username} className="h-24 w-24 shrink-0 rounded-3xl border-2 border-cyan-300/40 bg-slate-900 object-cover shadow-xl sm:h-32 sm:w-32" />
            <div className="min-w-0">
              <p className="text-[11px] font-black tracking-[.24em] text-cyan-300">BINERCRAFT MEMBER</p>
              <h1 className="mt-2 break-words text-2xl font-black text-white sm:text-4xl">{user.displayName || user.username}</h1>
              <p className="mt-2 text-sm font-medium text-slate-300">@{user.username}</p>
              <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-xs font-bold text-cyan-100"><span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />{roleLabel(user)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            {user.createdAt && <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2"><ProfileIcon name="calendar" size={15} />عضویت از {formatDate(user.createdAt)}</span>}
            <Link to="/blog" className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/20 bg-cyan-300/10 px-3 py-2 font-bold text-cyan-100 transition hover:bg-cyan-300/15">وبلاگ BinerCraft <ProfileIcon name="arrow" size={15} /></Link>
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-glass-border bg-glass-bg/55 p-5"><div className="flex items-center gap-3 text-primary-500"><span className="rounded-xl bg-primary-500/10 p-2.5"><ProfileIcon name="user" /></span><span className="text-xs font-bold text-text-secondary">نام (Name)</span></div><p className="mt-4 truncate text-lg font-black">{user.displayName || user.username}</p></article>
        <article className="rounded-2xl border border-glass-border bg-glass-bg/55 p-5"><div className="flex items-center gap-3 text-primary-500"><span className="rounded-xl bg-primary-500/10 p-2.5"><ProfileIcon name="briefcase" /></span><span className="text-xs font-bold text-text-secondary">نقش (Role)</span></div><p className="mt-4 truncate text-lg font-black">{roleLabel(user)}</p></article>
        <article className="rounded-2xl border border-glass-border bg-glass-bg/55 p-5"><div className="flex items-center gap-3 text-primary-500"><span className="rounded-xl bg-primary-500/10 p-2.5"><ProfileIcon name="briefcase" /></span><span className="text-xs font-bold text-text-secondary">حرفه / تخصص (Profession)</span></div><p className="mt-4 truncate text-lg font-black">{user.profession || 'ثبت نشده'}</p></article>
      </section>

      <section className="mt-5 grid gap-5 lg:grid-cols-[.8fr_1.2fr]">
        <article className="rounded-2xl border border-glass-border bg-glass-bg/55 p-5 sm:p-6">
          <p className="text-[11px] font-black tracking-[.2em] text-primary-500">ABOUT THE MEMBER</p>
          <h2 className="mt-2 text-xl font-black">درباره من (Bio)</h2>
          <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-8 text-text-secondary">{user.bio || 'این کاربر هنوز توضیحی برای پروفایل خود ثبت نکرده است.'}</p>
        </article>
        <section className="min-w-0 rounded-2xl border border-glass-border bg-glass-bg/55 p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-[11px] font-black tracking-[.2em] text-primary-500">WRITTEN BY THIS MEMBER</p><h2 className="mt-2 text-xl font-black">مطالب منتشرشده توسط {user.displayName || user.username}</h2></div>
            <span className="rounded-full border border-primary-500/20 bg-primary-500/5 px-3 py-1.5 text-xs font-black text-primary-500">{posts.length.toLocaleString('fa-IR')} مطلب</span>
          </div>
          {posts.length ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {posts.map(post => <PostCard key={post.id} post={post} />)}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-glass-border px-5 py-12 text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-500/10 text-primary-500"><ProfileIcon name="file" size={23} /></span>
              <p className="mt-4 font-bold">هنوز مطلبی منتشر نشده است.</p>
              <p className="mt-2 text-xs text-text-secondary">وقتی این کاربر مطلبی در وبلاگ منتشر کند، اینجا نمایش داده می‌شود.</p>
            </div>
          )}
        </section>
      </section>
    </main>
  )
}

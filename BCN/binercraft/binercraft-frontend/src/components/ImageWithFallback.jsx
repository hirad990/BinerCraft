import { useState } from 'react'
import Icon from './Icon.jsx'

export default function ImageWithFallback({ src, alt = '', className = '' }) {
  const [error, setError] = useState(false)
  if (error || !src) return <div className={`flex min-h-32 items-center justify-center rounded-lg bg-glass-bg text-cyan-300 ${className}`} role="img" aria-label={alt}><Icon name="image" size={34}/></div>
  return <img src={src} alt={alt} className={className} onError={() => setError(true)} loading="lazy" />
}

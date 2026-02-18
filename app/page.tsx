'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

// ── Star field canvas ────────────────────────────────────────
function StarField({ traveling }: { traveling: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const starsRef = useRef<{ x: number; y: number; z: number; pz: number }[]>([])
  const animRef = useRef<number>(0)
  const speedRef = useRef(0.5)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const W = canvas.width = window.innerWidth
    const H = canvas.height = window.innerHeight
    const NUM_STARS = 320

    starsRef.current = Array.from({ length: NUM_STARS }, () => ({
      x: Math.random() * W - W / 2,
      y: Math.random() * H - H / 2,
      z: Math.random() * W,
      pz: 0,
    }))

    const draw = () => {
      // Accelerate on travel
      if (traveling) {
        speedRef.current = Math.min(speedRef.current + 1.8, 42)
      } else {
        speedRef.current = Math.max(speedRef.current - 0.3, 0.5)
      }

      ctx.fillStyle = 'rgba(5, 5, 8, 0.18)'
      ctx.fillRect(0, 0, W, H)

      ctx.save()
      ctx.translate(W / 2, H / 2)

      starsRef.current.forEach(star => {
        star.pz = star.z
        star.z -= speedRef.current

        if (star.z <= 0) {
          star.x = Math.random() * W - W / 2
          star.y = Math.random() * H - H / 2
          star.z = W
          star.pz = W
        }

        const sx = (star.x / star.z) * W
        const sy = (star.y / star.z) * H
        const px = (star.x / star.pz) * W
        const py = (star.y / star.pz) * H

        const size = Math.max(0.4, (1 - star.z / W) * 2.4)
        const speed = speedRef.current
        const brightness = Math.min(1, (1 - star.z / W) + speed / 60)

        if (speed > 6) {
          // Draw streaks during travel
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(sx, sy)
          const alpha = Math.min(0.9, brightness)
          ctx.strokeStyle = `rgba(200, 210, 255, ${alpha})`
          ctx.lineWidth = size * 0.8
          ctx.stroke()
        } else {
          // Draw dots at rest
          ctx.beginPath()
          ctx.arc(sx, sy, size, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(200, 210, 255, ${brightness * 0.8})`
          ctx.fill()
        }
      })

      ctx.restore()
      animRef.current = requestAnimationFrame(draw)
    }

    draw()

    const handleResize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    window.addEventListener('resize', handleResize)

    return () => {
      cancelAnimationFrame(animRef.current)
      window.removeEventListener('resize', handleResize)
    }
  }, [traveling])

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full"
      style={{ zIndex: 0 }}
    />
  )
}

// ── Main page ────────────────────────────────────────────────
export default function HomePage() {
  const [query, setQuery] = useState('')
  const [traveling, setTraveling] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'launched' | 'fading'>('idle')
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = useCallback(async () => {
    const q = query.trim()
    if (!q || traveling) return

    setTraveling(true)
    setPhase('launched')

    // Travel animation plays for 1.6s then fade out UI and navigate
    await new Promise(r => setTimeout(r, 1100))
    setPhase('fading')
    await new Promise(r => setTimeout(r, 500))

    router.push(`/search?q=${encodeURIComponent(q)}`)
  }, [query, traveling, router])

  const handleMostValid = async () => {
    try {
      const res = await fetch('/api/polls/top')
      const data = await res.json()
      if (data.poll_id) {
        router.push(`/poll/${data.poll_id}`)
      }
    } catch {
      // silently fail — button just does nothing if no polls exist yet
    }
  }

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSubmit()
  }

  // Focus input on load
  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#050508]">
      {/* Star field */}
      <StarField traveling={traveling} />

      {/* Ambient glow behind search */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 60% 40% at 50% 55%, rgba(79,70,229,0.10) 0%, transparent 70%)',
          zIndex: 1,
        }}
      />

      {/* Main content */}
      <div
        className={cn(
          'relative flex flex-col items-center justify-center min-h-screen px-6 transition-all duration-500',
          phase === 'fading' && 'opacity-0 scale-95',
          phase === 'launched' && 'opacity-100',
        )}
        style={{ zIndex: 2 }}
      >
        {/* Logo / wordmark */}
        <div
          className={cn(
            'mb-14 flex flex-col items-center transition-all duration-700',
            phase === 'launched' && 'opacity-0 -translate-y-6',
          )}
        >
          <span
            className="text-[5.5rem] font-black leading-none tracking-tighter select-none"
            style={{
              fontFamily: "'Syne', sans-serif",
              background: 'linear-gradient(135deg, #e0e7ff 0%, #a5b4fc 40%, #818cf8 70%, #6366f1 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
              filter: 'drop-shadow(0 0 32px rgba(99,102,241,0.45))',
            }}
          >
            valid
          </span>
          <p
            className="mt-3 text-[0.95rem] font-light tracking-[0.22em] uppercase text-slate-400"
            style={{ fontFamily: "'DM Sans', sans-serif" }}
          >
            ask anything · get real answers
          </p>
        </div>

        {/* Search bar */}
        <div
          className={cn(
            'w-full max-w-2xl transition-all duration-700',
            phase === 'launched' && 'scale-110 opacity-0',
          )}
        >
          <div
            className="relative group"
            style={{
              filter: traveling ? 'drop-shadow(0 0 28px rgba(99,102,241,0.7))' : 'drop-shadow(0 0 12px rgba(99,102,241,0.25))',
              transition: 'filter 0.4s ease',
            }}
          >
            {/* Outer glow ring */}
            <div
              className="absolute -inset-[1px] rounded-2xl opacity-60 group-hover:opacity-90 transition-opacity duration-300"
              style={{
                background: 'linear-gradient(135deg, rgba(99,102,241,0.6), rgba(167,139,250,0.3), rgba(99,102,241,0.6))',
              }}
            />

            <div className="relative flex items-center rounded-2xl overflow-hidden"
              style={{ background: 'rgba(10, 10, 20, 0.92)', backdropFilter: 'blur(20px)' }}
            >
              {/* Search icon */}
              <div className="pl-5 pr-3 text-indigo-400 shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </div>

              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKey}
                placeholder="Ask me a question…"
                disabled={traveling}
                className="flex-1 bg-transparent py-5 pr-4 text-[1.05rem] text-slate-100 placeholder-slate-500 outline-none"
                style={{ fontFamily: "'DM Sans', sans-serif" }}
                autoComplete="off"
                spellCheck={false}
              />

              {/* Submit button */}
              <button
                onClick={handleSubmit}
                disabled={!query.trim() || traveling}
                className={cn(
                  'mr-2.5 shrink-0 flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-200',
                  query.trim() && !traveling
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-900/40 hover:scale-105 active:scale-95'
                    : 'bg-slate-800 text-slate-600 cursor-not-allowed',
                )}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="19" x2="12" y2="5" />
                  <polyline points="5 12 12 5 19 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Hint text */}
          <p
            className={cn(
              'mt-4 text-center text-xs text-slate-600 tracking-wide transition-all duration-500',
              phase === 'launched' && 'opacity-0',
            )}
            style={{ fontFamily: "'DM Sans', sans-serif" }}
          >
            No login. No profile. Completely anonymous.
          </p>
        </div>

        {/* Most Valid Today link */}
        <div
          className={cn(
            'mt-16 transition-all duration-700',
            phase === 'launched' && 'opacity-0 translate-y-4',
          )}
        >
          <button
            onClick={handleMostValid}
            className="group flex items-center gap-2 text-xs text-slate-600 hover:text-slate-400 tracking-widest uppercase transition-colors duration-200"
            style={{ fontFamily: "'DM Sans', sans-serif" }}
          >
            <span
              className="w-6 h-px bg-slate-700 group-hover:bg-slate-500 transition-colors duration-200"
            />
            Most Valid Today
            <span
              className="w-6 h-px bg-slate-700 group-hover:bg-slate-500 transition-colors duration-200"
            />
          </button>
        </div>
      </div>


    </div>
  )
}
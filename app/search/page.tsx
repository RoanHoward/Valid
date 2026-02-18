'use client'

import { useEffect, useState, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { Option } from '@/types/database'

type MatchResult =
  | { option: 1; poll_id: string; similarity: number; query: string }
  | { option: 2; nearest_poll_id: string; nearest_question: string; similarity: number; all_matches: { id: string; question: string; similarity: number }[]; query: string; embedding: number[] }
  | { option: 3; query: string; embedding: number[] }
  | null

interface PollPreview {
  id: string
  question: string
  vote_count: number
  comment_count: number
  options: Option[]
  similarity: number
}

// ── Near-match poll card with live data ──────────────────────
function NearPollCard({
  pollId,
  similarity,
  onSelect,
  rank,
}: {
  pollId: string
  similarity: number
  onSelect: (id: string) => void
  rank: number
}) {
  const [poll, setPoll] = useState<PollPreview | null>(null)

  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data } = await supabase
        .from('polls')
        .select('id, question, vote_count, comment_count, options(*)')
        .eq('id', pollId)
        .single()
      if (data) {
        const sorted = {
          ...data,
          options: data.options.sort((a: Option, b: Option) => a.position - b.position),
          similarity,
        }
        setPoll(sorted)
      }
    }
    load()
  }, [pollId, similarity])

  // Similarity label + color
  const matchLabel = similarity >= 0.73
    ? { text: 'Very close match', color: 'text-emerald-400', dot: 'bg-emerald-400' }
    : similarity >= 0.65
    ? { text: 'Close match', color: 'text-indigo-400', dot: 'bg-indigo-400' }
    : { text: 'Related poll', color: 'text-slate-500', dot: 'bg-slate-600' }

  if (!poll) {
    return (
      <div
        className="rounded-2xl p-5 animate-pulse"
        style={{ background: 'rgba(15,15,30,0.6)', border: '1px solid rgba(99,102,241,0.10)' }}
      >
        <div className="h-3 w-24 bg-slate-800 rounded mb-3" />
        <div className="h-4 w-3/4 bg-slate-800 rounded mb-2" />
        <div className="h-4 w-1/2 bg-slate-800 rounded" />
      </div>
    )
  }

  const topOptions = poll.options.slice(0, 3)
  const totalVotes = poll.vote_count

  return (
    <div
      className={cn(
        'group relative rounded-2xl p-5 cursor-pointer transition-all duration-200 hover:scale-[1.01]',
        rank === 0 && 'ring-1 ring-indigo-500/30',
      )}
      style={{
        background: 'rgba(15,15,30,0.75)',
        border: rank === 0
          ? '1px solid rgba(99,102,241,0.30)'
          : '1px solid rgba(99,102,241,0.12)',
        backdropFilter: 'blur(12px)',
        boxShadow: rank === 0 ? '0 0 30px rgba(99,102,241,0.08)' : 'none',
      }}
      onClick={() => onSelect(poll.id)}
    >
      {/* Match quality badge */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <span className={cn('w-1.5 h-1.5 rounded-full', matchLabel.dot)} />
          <span className={cn('text-xs tracking-wide', matchLabel.color)}>{matchLabel.text}</span>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <span>{totalVotes} vote{totalVotes !== 1 ? 's' : ''}</span>
          <span>·</span>
          <span>{poll.comment_count} comment{poll.comment_count !== 1 ? 's' : ''}</span>
        </div>
      </div>

      {/* Question */}
      <p className="text-slate-200 text-base leading-snug font-medium mb-4 group-hover:text-white transition-colors">
        {poll.question}
      </p>

      {/* Options preview — mini bars */}
      {topOptions.length > 0 && totalVotes > 0 && (
        <div className="flex flex-col gap-1.5 mb-4">
          {topOptions.map(opt => {
            const pct = totalVotes > 0 ? Math.round((opt.vote_count / totalVotes) * 100) : 0
            return (
              <div key={opt.id} className="flex items-center gap-2">
                <span className="text-xs text-slate-700 w-3 shrink-0">
                  {String.fromCharCode(65 + opt.position)}
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600/50 transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs text-slate-600 w-7 text-right shrink-0">{pct}%</span>
                <span className="text-xs text-slate-500 truncate max-w-[120px]">{opt.text}</span>
              </div>
            )
          })}
          {poll.options.length > 3 && (
            <p className="text-xs text-slate-700 pl-5">+{poll.options.length - 3} more options</p>
          )}
        </div>
      )}

      {topOptions.length > 0 && totalVotes === 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {topOptions.map(opt => (
            <span
              key={opt.id}
              className="text-xs text-slate-600 bg-slate-800/60 rounded-lg px-2.5 py-1"
            >
              {opt.text}
            </span>
          ))}
        </div>
      )}

      {/* CTA */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-700">Go to this poll</span>
        <svg
          className="text-indigo-500 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-150"
          width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
        >
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="12 5 19 12 12 19" />
        </svg>
      </div>
    </div>
  )
}

// ── Main search content ──────────────────────────────────────
function SearchContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const query = searchParams.get('q') || ''

  const [result, setResult] = useState<MatchResult>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!query) { router.replace('/'); return }

    const match = async () => {
      try {
        const res = await fetch('/api/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query }),
        })
        if (!res.ok) throw new Error('Match failed')
        setResult(await res.json())
      } catch {
        setError('Something went wrong. Please try again.')
      } finally {
        setLoading(false)
        setTimeout(() => setVisible(true), 80)
      }
    }
    match()
  }, [query, router])

  // Option 1 — silent redirect
  useEffect(() => {
    if (result?.option === 1) router.replace(`/poll/${result.poll_id}`)
  }, [result, router])

  return (
    <div
      className={cn(
        'min-h-screen bg-[#050508] flex flex-col items-center justify-center px-6 py-20 transition-all duration-700',
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4',
      )}
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Ambient glow */}
      <div className="fixed inset-0 pointer-events-none" style={{
        background: 'radial-gradient(ellipse 50% 35% at 50% 50%, rgba(79,70,229,0.06) 0%, transparent 70%)',
      }} />

      {/* Back */}
      <button
        onClick={() => router.push('/')}
        className="fixed top-6 left-6 flex items-center gap-2 text-xs text-slate-600 hover:text-slate-400 tracking-widest uppercase transition-colors z-10"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        Back
      </button>

      <div className="relative w-full max-w-xl">
        {/* Query */}
        <p className="text-xs text-slate-600 tracking-widest uppercase mb-2">Your query</p>
        <h1
          className="text-xl font-semibold text-slate-200 mb-8 leading-snug"
          style={{ fontFamily: "'Syne', sans-serif" }}
        >
          "{query}"
        </h1>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center gap-4 py-16">
            <div className="flex gap-1.5">
              {[0, 1, 2].map(i => (
                <span key={i} className="w-1.5 h-1.5 rounded-full bg-indigo-500"
                  style={{ animation: 'dotPulse 1.2s ease-in-out infinite', animationDelay: `${i * 0.2}s` }}
                />
              ))}
            </div>
            <p className="text-sm text-slate-600 tracking-wide">Searching the universe…</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-xl border border-red-900/40 bg-red-950/20 px-5 py-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Option 1 — redirecting */}
        {result?.option === 1 && (
          <div className="flex items-center justify-center gap-3 py-12 text-slate-400 text-sm">
            <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            Found it — taking you there…
          </div>
        )}

        {/* ── OPTION 2 ─────────────────────────────────────── */}
        {result?.option === 2 && (
          <div className="flex flex-col gap-3">

            {/* Context line */}
            <div className="flex items-center gap-2 mb-1">
              <div className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              <p className="text-sm text-slate-500">
                {result.all_matches.length === 1
                  ? 'We found a poll similar to yours.'
                  : `We found ${result.all_matches.length} polls similar to yours.`}
              </p>
            </div>

            {/* All near-match cards, ranked */}
            {result.all_matches.map((match, i) => (
              <NearPollCard
                key={match.id}
                pollId={match.id}
                similarity={match.similarity}
                rank={i}
                onSelect={id => router.push(`/poll/${id}`)}
              />
            ))}

            {/* Divider */}
            <div className="flex items-center gap-3 my-2">
              <div className="flex-1 h-px bg-slate-800" />
              <span className="text-xs text-slate-700 tracking-wider uppercase">None of these?</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>

            {/* Create own — now a proper CTA */}
            <button
              className="w-full rounded-2xl py-4 px-5 text-sm font-semibold text-white transition-all duration-200 hover:scale-[1.01] active:scale-[0.99]"
              style={{
                background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                boxShadow: '0 0 20px rgba(99,102,241,0.25)',
              }}
              onClick={() => router.push(`/create?q=${encodeURIComponent(query)}`)}
            >
              Create my own poll →
            </button>
          </div>
        )}

        {/* Option 3 — no match */}
        {result?.option === 3 && (
          <div className="flex flex-col gap-4">
            <div
              className="rounded-2xl p-5"
              style={{
                background: 'rgba(15,15,30,0.7)',
                border: '1px solid rgba(99,102,241,0.12)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <p className="text-xs text-slate-600 tracking-widest uppercase mb-3">No poll found</p>
              <p className="text-slate-300 text-sm leading-relaxed">
                This question doesn't exist yet. Create it and it'll be live for everyone instantly.
              </p>
            </div>
            <button
              className="w-full rounded-2xl py-4 px-5 text-sm font-semibold text-white transition-all duration-200 hover:scale-[1.01] active:scale-[0.99]"
              style={{
                background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                boxShadow: '0 0 20px rgba(99,102,241,0.35)',
              }}
              onClick={() => router.push(`/create?q=${encodeURIComponent(query)}`)}
            >
              Create this poll →
            </button>
          </div>
        )}
      </div>

      <style>{`
        @keyframes dotPulse {
          0%, 100% { opacity: 0.3; transform: scale(0.85); }
          50% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#050508] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <SearchContent />
    </Suspense>
  )
}
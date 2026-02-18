'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { getFingerprint } from '@/lib/fingerprint'
import { cn } from '@/lib/utils'

function CreateContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const question = searchParams.get('q') || ''

  const [options, setOptions] = useState<string[]>(['', ''])
  const [generating, setGenerating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!question) router.replace('/')
    setTimeout(() => setVisible(true), 80)
  }, [question, router])

  const addOption = () => {
    if (options.length < 5) setOptions([...options, ''])
  }

  const removeOption = (i: number) => {
    if (options.length <= 2) return
    setOptions(options.filter((_, idx) => idx !== i))
  }

  const updateOption = (i: number, val: string) => {
    const updated = [...options]
    updated[i] = val
    setOptions(updated)
  }

  const handleAutoGenerate = async () => {
    if (!question || generating) return
    setGenerating(true)
    setError(null)

    try {
      const res = await fetch('/api/generate-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      })
      if (!res.ok) throw new Error('Generation failed')
      const data = await res.json()
      setOptions(data.options.map((o: string) => o))
    } catch {
      setError('Could not auto-generate options. Try writing them manually.')
    } finally {
      setGenerating(false)
    }
  }

  const handleSubmit = async () => {
    const cleanOptions = options.map(o => o.trim()).filter(Boolean)
    if (cleanOptions.length < 2) {
      setError('Add at least 2 options.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const fingerprint = await getFingerprint()

      const res = await fetch('/api/polls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          options: cleanOptions,
          fingerprint,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create poll')
      }

      const { poll_id } = await res.json()
      router.push(`/poll/${poll_id}`)

    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
      setSubmitting(false)
    }
  }

  const filledOptions = options.filter(o => o.trim()).length
  const canSubmit = filledOptions >= 2 && !submitting

  return (
    <div
      className={cn(
        'min-h-screen bg-[#050508] flex flex-col items-center justify-center px-6 py-16 transition-all duration-700',
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4',
      )}
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Ambient glow */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 50% 35% at 50% 50%, rgba(79,70,229,0.07) 0%, transparent 70%)',
        }}
      />

      {/* Back button */}
      <button
        onClick={() => router.back()}
        className="fixed top-6 left-6 flex items-center gap-2 text-xs text-slate-600 hover:text-slate-400 tracking-widest uppercase transition-colors z-10"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
        Back
      </button>

      <div className="relative w-full max-w-xl">

        {/* Question display */}
        <div className="mb-8">
          <p className="text-xs text-slate-600 tracking-widest uppercase mb-2">New poll</p>
          <h1
            className="text-xl font-semibold text-slate-200 leading-snug"
            style={{ fontFamily: "'Syne', sans-serif" }}
          >
            "{question}"
          </h1>
        </div>

        {/* Options area */}
        <div
          className="rounded-2xl p-5 mb-4"
          style={{
            background: 'rgba(15, 15, 30, 0.7)',
            border: '1px solid rgba(99,102,241,0.15)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs text-slate-500 tracking-widest uppercase">Options</p>

            {/* Auto-generate button */}
            <button
              onClick={handleAutoGenerate}
              disabled={generating}
              className={cn(
                'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all duration-200',
                generating
                  ? 'text-slate-600 bg-slate-800/50 cursor-not-allowed'
                  : 'text-indigo-400 bg-indigo-950/40 hover:bg-indigo-900/40 border border-indigo-900/50 hover:border-indigo-700/50',
              )}
            >
              {generating ? (
                <>
                  <span className="w-3 h-3 border border-indigo-500 border-t-transparent rounded-full animate-spin" />
                  Generating…
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                  </svg>
                  Auto generate
                </>
              )}
            </button>
          </div>

          {/* Option inputs */}
          <div className="flex flex-col gap-2.5">
            {options.map((opt, i) => (
              <div key={i} className="flex items-center gap-2.5 group">
                {/* Letter label */}
                <span className="shrink-0 w-6 h-6 flex items-center justify-center rounded text-xs font-semibold text-slate-600 bg-slate-800/60">
                  {String.fromCharCode(65 + i)}
                </span>

                <input
                  type="text"
                  value={opt}
                  onChange={e => updateOption(i, e.target.value)}
                  placeholder={`Option ${String.fromCharCode(65 + i)}`}
                  maxLength={120}
                  className="flex-1 bg-transparent border border-slate-800 hover:border-slate-700 focus:border-indigo-600 rounded-xl px-4 py-2.5 text-sm text-slate-200 placeholder-slate-700 outline-none transition-colors duration-150"
                />

                {/* Remove button — only show if > 2 options */}
                {options.length > 2 && (
                  <button
                    onClick={() => removeOption(i)}
                    className="shrink-0 w-6 h-6 flex items-center justify-center text-slate-700 hover:text-slate-400 opacity-0 group-hover:opacity-100 transition-all duration-150"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add option */}
          {options.length < 5 && (
            <button
              onClick={addOption}
              className="mt-3 flex items-center gap-1.5 text-xs text-slate-700 hover:text-slate-500 transition-colors duration-150"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Add option {options.length < 5 ? `(${5 - options.length} remaining)` : ''}
            </button>
          )}
        </div>

        {/* Error */}
        {error && (
          <p className="text-xs text-red-400 mb-4 px-1">{error}</p>
        )}

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className={cn(
            'w-full rounded-2xl py-4 text-sm font-semibold tracking-wide transition-all duration-200',
            canSubmit
              ? 'text-white hover:scale-[1.01] active:scale-[0.99]'
              : 'text-slate-600 cursor-not-allowed',
          )}
          style={canSubmit ? {
            background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
            boxShadow: '0 0 24px rgba(99,102,241,0.3)',
          } : {
            background: 'rgba(30,30,50,0.5)',
          }}
        >
          {submitting ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Creating poll…
            </span>
          ) : (
            'Launch poll →'
          )}
        </button>

        <p className="text-center text-xs text-slate-700 mt-4 tracking-wide">
          Once created, this poll is live for everyone.
        </p>
      </div>
    </div>
  )
}

export default function CreatePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#050508] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <CreateContent />
    </Suspense>
  )
}

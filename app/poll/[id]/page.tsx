'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { getFingerprint } from '@/lib/fingerprint'
import { cn } from '@/lib/utils'
import type { Option, Comment } from '@/types/database'

interface PollData {
  id: string
  question: string
  vote_count: number
  comment_count: number
  created_at: string
  options: Option[]
}

// ── Vote bar component ───────────────────────────────────────
function VoteBar({ option, totalVotes, isVoted, onVote, hasVoted }:
  { option: Option; totalVotes: number; isVoted: boolean; onVote: (id: string) => void; hasVoted: boolean }
) {
  const pct = totalVotes > 0 ? Math.round((option.vote_count / totalVotes) * 100) : 0

  return (
    <button
      onClick={() => !hasVoted && onVote(option.id)}
      disabled={hasVoted}
      className={cn(
        'relative w-full rounded-xl overflow-hidden text-left transition-all duration-200 group',
        !hasVoted && 'hover:scale-[1.005]',
        isVoted && 'ring-1 ring-indigo-500/60',
      )}
      style={{ background: 'rgba(15,15,30,0.7)', border: '1px solid rgba(99,102,241,0.12)' }}
    >
      {/* Fill bar */}
      {hasVoted && (
        <div
          className="absolute inset-y-0 left-0 transition-all duration-700 ease-out"
          style={{
            width: `${pct}%`,
            background: isVoted
              ? 'rgba(99,102,241,0.18)'
              : 'rgba(99,102,241,0.06)',
          }}
        />
      )}

      <div className="relative flex items-center justify-between px-4 py-3.5 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Letter badge */}
          <span
            className={cn(
              'shrink-0 w-6 h-6 rounded flex items-center justify-center text-xs font-semibold',
              isVoted
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 text-slate-500',
            )}
          >
            {String.fromCharCode(65 + option.position)}
          </span>
          <span className={cn(
            'text-sm leading-snug truncate',
            isVoted ? 'text-slate-200 font-medium' : 'text-slate-300',
          )}>
            {option.text}
          </span>
        </div>

        {hasVoted && (
          <span className={cn(
            'shrink-0 text-xs font-semibold tabular-nums',
            isVoted ? 'text-indigo-400' : 'text-slate-600',
          )}>
            {pct}%
          </span>
        )}

        {!hasVoted && (
          <svg className="shrink-0 text-slate-700 group-hover:text-indigo-500 transition-colors" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        )}
      </div>
    </button>
  )
}

// ── Comment component ────────────────────────────────────────
function CommentItem({ comment, onUpvote, myFingerprint }:
  { comment: Comment & { my_vote?: boolean }; onUpvote: (id: string) => void; myFingerprint: string }
) {
  const timeAgo = (dateStr: string) => {
    const diff = Date.now() - new Date(dateStr).getTime()
    const m = Math.floor(diff / 60000)
    if (m < 1) return 'just now'
    if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60)
    if (h < 24) return `${h}h ago`
    return `${Math.floor(h / 24)}d ago`
  }

  return (
    <div className="py-3 border-b border-slate-800/60 last:border-0">
      <p className="text-sm text-slate-300 leading-relaxed mb-2">{comment.body}</p>
      <div className="flex items-center gap-3">
        <span className="text-xs text-slate-700">{timeAgo(comment.created_at)}</span>
        <button
          onClick={() => onUpvote(comment.id)}
          className={cn(
            'flex items-center gap-1 text-xs transition-colors duration-150',
            comment.my_vote
              ? 'text-indigo-400'
              : 'text-slate-700 hover:text-slate-500',
          )}
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill={comment.my_vote ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z" />
            <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
          </svg>
          {comment.vote_count > 0 ? comment.vote_count : ''}
        </button>
      </div>
    </div>
  )
}

// ── Main poll page ───────────────────────────────────────────
export default function PollPage({ params }: { params: { id: string } }) {
  const router = useRouter()
  const pollId = params.id

  const [poll, setPoll] = useState<PollData | null>(null)
  const [loading, setLoading] = useState(true)
  const [fingerprint, setFingerprint] = useState<string>('')
  const [votedOptionId, setVotedOptionId] = useState<string | null>(null)
  const [localVoteCounts, setLocalVoteCounts] = useState<Record<string, number>>({})
  const [comments, setComments] = useState<(Comment & { my_vote?: boolean })[]>([])
  const [commentSort, setCommentSort] = useState<'new' | 'top'>('new')
  const [newComment, setNewComment] = useState('')
  const [postingComment, setPostingComment] = useState(false)
  const [synthesis, setSynthesis] = useState<string | null>(null)
  const [visible, setVisible] = useState(false)
  const [commentVotes, setCommentVotes] = useState<Set<string>>(new Set())

  // Load poll data
  useEffect(() => {
    const load = async () => {
      const supabase = createClient()
      const { data, error } = await supabase
        .from('polls')
        .select('*, options(*)')
        .eq('id', pollId)
        .single()

      if (error || !data) {
        router.replace('/')
        return
      }

      const sorted = { ...data, options: data.options.sort((a: Option, b: Option) => a.position - b.position) }
      setPoll(sorted)

      // Init local vote counts
      const counts: Record<string, number> = {}
      data.options.forEach((o: Option) => { counts[o.id] = o.vote_count })
      setLocalVoteCounts(counts)

      setLoading(false)
      setTimeout(() => setVisible(true), 80)
    }
    load()
  }, [pollId, router])

  // Load fingerprint + check existing vote
  useEffect(() => {
    const init = async () => {
      const fp = await getFingerprint()
      setFingerprint(fp)

      const res = await fetch(`/api/vote?poll_id=${pollId}&fingerprint=${fp}`)
      const data = await res.json()
      if (data.voted) setVotedOptionId(data.option_id)
    }
    init()
  }, [pollId])

  // Load comments
  const loadComments = useCallback(async () => {
    const res = await fetch(`/api/comment?poll_id=${pollId}&sort=${commentSort}`)
    const data = await res.json()
    if (data.comments) {
      setComments(data.comments.map((c: Comment) => ({
        ...c,
        my_vote: commentVotes.has(c.id),
      })))
    }
  }, [pollId, commentSort, commentVotes])

  useEffect(() => { loadComments() }, [loadComments])

  // Load Group Choice once poll is loaded and has enough data
  useEffect(() => {
    if (!poll || (poll.vote_count < 3 && poll.comment_count < 2)) return
    fetch(`/api/group-choice?poll_id=${pollId}`)
      .then(r => r.json())
      .then(d => { if (d.synthesis) setSynthesis(d.synthesis) })
  }, [poll, pollId])

  const handleVote = async (optionId: string) => {
    if (!fingerprint || votedOptionId) return

    // Optimistic update
    setVotedOptionId(optionId)
    setLocalVoteCounts(prev => ({ ...prev, [optionId]: (prev[optionId] || 0) + 1 }))

    const res = await fetch('/api/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ poll_id: pollId, option_id: optionId, fingerprint }),
    })

    if (!res.ok) {
      // Revert on failure
      setVotedOptionId(null)
      setLocalVoteCounts(prev => ({ ...prev, [optionId]: (prev[optionId] || 1) - 1 }))
    }
  }

  const handleComment = async () => {
    if (!newComment.trim() || postingComment || !fingerprint) return
    setPostingComment(true)

    const res = await fetch('/api/comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ poll_id: pollId, body: newComment.trim(), fingerprint }),
    })

    if (res.ok) {
      setNewComment('')
      await loadComments()
    }
    setPostingComment(false)
  }

  const handleUpvote = async (commentId: string) => {
    if (!fingerprint || commentVotes.has(commentId)) return

    setCommentVotes(prev => new Set([...prev, commentId]))
    setComments(prev => prev.map(c =>
      c.id === commentId ? { ...c, vote_count: c.vote_count + 1, my_vote: true } : c
    ))

    await fetch('/api/comment', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comment_id: commentId, fingerprint }),
    })
  }

  const totalVotes = Object.values(localVoteCounts).reduce((a, b) => a + b, 0)

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050508] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!poll) return null

  return (
    <div
      className={cn(
        'min-h-screen bg-[#050508] transition-all duration-700',
        visible ? 'opacity-100' : 'opacity-0',
      )}
      style={{ fontFamily: "'DM Sans', sans-serif" }}
    >
      {/* Ambient glow */}
      <div className="fixed inset-0 pointer-events-none" style={{
        background: 'radial-gradient(ellipse 60% 30% at 50% 0%, rgba(79,70,229,0.08) 0%, transparent 60%)',
      }} />

      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-10 flex items-center justify-between px-6 py-4">
        <button
          onClick={() => router.push('/')}
          className="flex items-center gap-2 text-xs text-slate-600 hover:text-slate-400 tracking-widest uppercase transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          New query
        </button>

        <span
          className="text-lg font-black tracking-tighter"
          style={{
            fontFamily: "'Syne', sans-serif",
            background: 'linear-gradient(135deg, #a5b4fc, #6366f1)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
          }}
        >
          valid
        </span>
      </header>

      {/* Main content */}
      <main className="relative max-w-xl mx-auto px-6 pt-20 pb-24">

        {/* Question */}
        <div className="mb-6 pt-4">
          <h1
            className="text-xl font-semibold text-slate-100 leading-snug mb-2"
            style={{ fontFamily: "'Syne', sans-serif" }}
          >
            {poll.question}
          </h1>
          <p className="text-xs text-slate-700">
            {totalVotes} vote{totalVotes !== 1 ? 's' : ''} · {poll.comment_count} comment{poll.comment_count !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Vote options */}
        <div className="flex flex-col gap-2 mb-6">
          {poll.options.map(option => (
            <VoteBar
              key={option.id}
              option={{ ...option, vote_count: localVoteCounts[option.id] ?? option.vote_count }}
              totalVotes={totalVotes}
              isVoted={votedOptionId === option.id}
              onVote={handleVote}
              hasVoted={!!votedOptionId}
            />
          ))}
        </div>

        {/* Group Choice */}
        <div
          className="rounded-xl p-4 mb-8"
          style={{
            background: 'rgba(15,15,30,0.6)',
            border: '1px solid rgba(99,102,241,0.15)',
            backdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-slow" />
            <p className="text-xs font-semibold text-indigo-400 tracking-widest uppercase">Group Choice</p>
          </div>

          {synthesis ? (
            <p className="text-sm text-slate-300 leading-relaxed">{synthesis}</p>
          ) : (
            <p className="text-sm text-slate-600 italic">
              {poll.vote_count < 3
                ? `Needs ${3 - poll.vote_count} more vote${3 - poll.vote_count !== 1 ? 's' : ''} to synthesize a group answer.`
                : 'Generating group answer…'}
            </p>
          )}
        </div>

        {/* Comments section */}
        <div>
          {/* Comment input */}
          <div
            className="rounded-xl overflow-hidden mb-5"
            style={{
              background: 'rgba(15,15,30,0.7)',
              border: '1px solid rgba(99,102,241,0.12)',
            }}
          >
            <textarea
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              placeholder="Share your thoughts anonymously…"
              maxLength={500}
              rows={2}
              className="w-full bg-transparent px-4 pt-3 pb-2 text-sm text-slate-200 placeholder-slate-700 outline-none resize-none"
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleComment()
              }}
            />
            <div className="flex items-center justify-between px-3 pb-2.5">
              <span className="text-xs text-slate-800">{newComment.length}/500</span>
              <button
                onClick={handleComment}
                disabled={!newComment.trim() || postingComment}
                className={cn(
                  'text-xs px-3 py-1.5 rounded-lg transition-all duration-150',
                  newComment.trim() && !postingComment
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    : 'bg-slate-800 text-slate-600 cursor-not-allowed',
                )}
              >
                {postingComment ? 'Posting…' : 'Post'}
              </button>
            </div>
          </div>

          {/* Sort tabs */}
          <div className="flex items-center gap-4 mb-3">
            <span className="text-xs text-slate-700 uppercase tracking-widest">Comments</span>
            <div className="flex gap-1 ml-auto">
              {(['new', 'top'] as const).map(s => (
                <button
                  key={s}
                  onClick={() => setCommentSort(s)}
                  className={cn(
                    'text-xs px-3 py-1 rounded-lg capitalize transition-colors',
                    commentSort === s
                      ? 'bg-slate-800 text-slate-300'
                      : 'text-slate-700 hover:text-slate-500',
                  )}
                >
                  {s === 'top' ? 'Most Valid' : 'New'}
                </button>
              ))}
            </div>
          </div>

          {/* Comments list */}
          {comments.length === 0 ? (
            <p className="text-sm text-slate-700 py-6 text-center">No comments yet. Be the first.</p>
          ) : (
            <div>
              {comments.map(comment => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  onUpvote={handleUpvote}
                  myFingerprint={fingerprint}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

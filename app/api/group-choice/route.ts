import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { createClient, createServiceClient } from '@/lib/supabase/server'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

// Regenerate if votes or comments have grown by this much since last synthesis
const REGEN_THRESHOLD = 10

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const poll_id = searchParams.get('poll_id')

  if (!poll_id) {
    return NextResponse.json({ error: 'Missing poll_id' }, { status: 400 })
  }

  const supabase = createClient()

  // Fetch poll + options + current counts
  const { data: poll, error: pollError } = await supabase
    .from('polls')
    .select('*, options(*)')
    .eq('id', poll_id)
    .single()

  if (pollError || !poll) {
    return NextResponse.json({ error: 'Poll not found' }, { status: 404 })
  }

  // Need at least 3 votes or 2 comments to synthesize anything meaningful
  if (poll.vote_count < 3 && poll.comment_count < 2) {
    return NextResponse.json({ synthesis: null, reason: 'not_enough_data' })
  }

  // Check cache
  const { data: cached } = await supabase
    .from('group_choice_cache')
    .select('*')
    .eq('poll_id', poll_id)
    .maybeSingle()

  // Return cache if it's still fresh enough
  if (cached) {
    const voteDelta = poll.vote_count - cached.vote_snapshot
    const commentDelta = poll.comment_count - cached.comment_snapshot
    if (voteDelta < REGEN_THRESHOLD && commentDelta < REGEN_THRESHOLD) {
      return NextResponse.json({ synthesis: cached.synthesis })
    }
  }

  // Need to generate — fetch top comments too
  const { data: comments } = await supabase
    .from('comments')
    .select('body, vote_count')
    .eq('poll_id', poll_id)
    .order('vote_count', { ascending: false })
    .limit(15)

  // Build context for OpenAI
  const optionLines = poll.options
    .sort((a: { position: number }, b: { position: number }) => a.position - b.position)
    .map((o: { text: string; vote_count: number }) => `- ${o.text}: ${o.vote_count} votes`)
    .join('\n')

  const commentLines = comments && comments.length > 0
    ? comments.map((c: { body: string; vote_count: number }) => `"${c.body}" (${c.vote_count} upvotes)`).join('\n')
    : 'No comments yet.'

  const prompt = `You are synthesizing community opinion for a poll.

Poll question: "${poll.question}"

Vote breakdown:
${optionLines}

Top community comments:
${commentLines}

Write a single concise paragraph (2-3 sentences max) that summarizes what the community thinks. Be direct. Reflect the actual data — don't be neutral if the votes clearly favor one option. Do not mention vote numbers directly.`

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      max_tokens: 150,
      temperature: 0.4,
      messages: [{ role: 'user', content: prompt }],
    })

    const synthesis = completion.choices[0]?.message?.content?.trim()
    if (!synthesis) throw new Error('Empty synthesis')

    // Cache it — upsert so we overwrite stale cache
    const serviceSupabase = createServiceClient()
    await serviceSupabase
      .from('group_choice_cache')
      .upsert({
        poll_id,
        synthesis,
        vote_snapshot: poll.vote_count,
        comment_snapshot: poll.comment_count,
      }, { onConflict: 'poll_id' })

    return NextResponse.json({ synthesis })

  } catch (err) {
    console.error('Group choice error:', err)
    // Return stale cache if we have it, rather than failing
    if (cached) return NextResponse.json({ synthesis: cached.synthesis })
    return NextResponse.json({ synthesis: null, reason: 'generation_failed' })
  }
}

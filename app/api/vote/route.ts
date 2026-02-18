import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  try {
    const { poll_id, option_id, fingerprint } = await req.json()

    if (!poll_id || !option_id || !fingerprint) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const supabase = createServiceClient()

    // Check if already voted
    const { data: existing } = await supabase
      .from('votes')
      .select('id, option_id')
      .eq('poll_id', poll_id)
      .eq('fingerprint', fingerprint)
      .maybeSingle()

    if (existing) {
      return NextResponse.json({
        already_voted: true,
        option_id: existing.option_id,
      }, { status: 200 })
    }

    // Cast vote
    const { error } = await supabase
      .from('votes')
      .insert({ poll_id, option_id, fingerprint })

    if (error) {
      // Unique constraint violation = race condition, they voted already
      if (error.code === '23505') {
        return NextResponse.json({ already_voted: true, option_id }, { status: 200 })
      }
      console.error('Vote error:', error)
      return NextResponse.json({ error: 'Failed to cast vote' }, { status: 500 })
    }

    return NextResponse.json({ success: true, option_id }, { status: 201 })

  } catch (err) {
    console.error('Vote API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET — check if fingerprint has voted on a poll
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const poll_id = searchParams.get('poll_id')
  const fingerprint = searchParams.get('fingerprint')

  if (!poll_id || !fingerprint) {
    return NextResponse.json({ error: 'Missing params' }, { status: 400 })
  }

  const supabase = createClient()
  const { data } = await supabase
    .from('votes')
    .select('option_id')
    .eq('poll_id', poll_id)
    .eq('fingerprint', fingerprint)
    .maybeSingle()

  return NextResponse.json({ voted: !!data, option_id: data?.option_id ?? null })
}

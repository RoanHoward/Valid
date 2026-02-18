import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  try {
    const supabase = createClient()

    // Try today's most voted poll first
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

    const { data: todayTop } = await supabase
      .from('polls')
      .select('id')
      .gte('created_at', since)
      .order('vote_count', { ascending: false })
      .limit(1)
      .single()

    if (todayTop) {
      return NextResponse.json({ poll_id: todayTop.id })
    }

    // No polls today — fall back to all-time most voted
    const { data: allTimeTop } = await supabase
      .from('polls')
      .select('id')
      .order('vote_count', { ascending: false })
      .limit(1)
      .single()

    if (allTimeTop) {
      return NextResponse.json({ poll_id: allTimeTop.id })
    }

    // No polls exist at all yet
    return NextResponse.json({ poll_id: null })

  } catch (err) {
    console.error('Top poll error:', err)
    return NextResponse.json({ poll_id: null })
  }
}
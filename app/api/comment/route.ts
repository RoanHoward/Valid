import { NextRequest, NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

// POST — add a comment
export async function POST(req: NextRequest) {
  try {
    const { poll_id, body, fingerprint, option_id } = await req.json()

    if (!poll_id || !body?.trim() || !fingerprint) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (body.trim().length > 500) {
      return NextResponse.json({ error: 'Comment too long (max 500 chars)' }, { status: 400 })
    }

    const supabase = createServiceClient()

    const { data, error } = await supabase
      .from('comments')
      .insert({
        poll_id,
        body: body.trim(),
        fingerprint,
        option_id: option_id || null,
      })
      .select()
      .single()

    if (error) {
      console.error('Comment error:', error)
      return NextResponse.json({ error: 'Failed to post comment' }, { status: 500 })
    }

    return NextResponse.json({ comment: data }, { status: 201 })

  } catch (err) {
    console.error('Comment API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// PATCH — upvote a comment
export async function PATCH(req: NextRequest) {
  try {
    const { comment_id, fingerprint } = await req.json()

    if (!comment_id || !fingerprint) {
      return NextResponse.json({ error: 'Missing fields' }, { status: 400 })
    }

    const supabase = createServiceClient()

    const { error } = await supabase
      .from('comment_votes')
      .insert({ comment_id, fingerprint })

    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ already_voted: true }, { status: 200 })
      }
      return NextResponse.json({ error: 'Failed to upvote' }, { status: 500 })
    }

    return NextResponse.json({ success: true }, { status: 201 })

  } catch (err) {
    console.error('Comment vote error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

// GET — fetch comments for a poll
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const poll_id = searchParams.get('poll_id')
  const sort = searchParams.get('sort') || 'new' // 'new' | 'top'

  if (!poll_id) {
    return NextResponse.json({ error: 'Missing poll_id' }, { status: 400 })
  }

  const supabase = createClient()

  const query = supabase
    .from('comments')
    .select('*')
    .eq('poll_id', poll_id)

  if (sort === 'top') {
    query.order('vote_count', { ascending: false })
  } else {
    query.order('created_at', { ascending: false })
  }

  const { data, error } = await query.limit(50)

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch comments' }, { status: 500 })
  }

  return NextResponse.json({ comments: data })
}

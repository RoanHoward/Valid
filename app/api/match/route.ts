import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { createClient } from '@/lib/supabase/server'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

// Cosine similarity threshold — above this = "exact match" (Option 1)
// Between 0.55-0.78 = "near match" (Option 2)
// Below 0.55 = no match (Option 3)
const EXACT_THRESHOLD = 0.78
const NEAR_THRESHOLD = 0.55

export async function POST(req: NextRequest) {
  try {
    const { query } = await req.json()

    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 })
    }

    const trimmed = query.trim()

    // 1. Embed the user's query
    const embeddingRes = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: trimmed,
    })
    const embedding = embeddingRes.data[0].embedding

    // 2. Find nearest polls via pgvector cosine similarity
    const supabase = createClient()
    const { data: matches, error } = await supabase.rpc('match_polls', {
      query_embedding: embedding,
      match_threshold: NEAR_THRESHOLD,
      match_count: 5,
    })

    if (error) {
      console.error('Supabase match error:', error)
      return NextResponse.json({ error: 'Matching failed' }, { status: 500 })
    }

    // 3. Determine which Option we're in
    if (!matches || matches.length === 0) {
      // Option 3 — no match, create new poll
      return NextResponse.json({
        option: 3,
        query: trimmed,
        embedding,
      })
    }

    const top = matches[0]

    if (top.similarity >= EXACT_THRESHOLD) {
      // Option 1 — existing poll is close enough to be the same
      return NextResponse.json({
        option: 1,
        poll_id: top.id,
        similarity: top.similarity,
        query: trimmed,
      })
    }

    // Option 2 — near match exists, show it as suggestion
    return NextResponse.json({
      option: 2,
      nearest_poll_id: top.id,
      nearest_question: top.question,
      similarity: top.similarity,
      all_matches: matches.slice(0, 3),
      query: trimmed,
      embedding,
    })

  } catch (err) {
    console.error('Match API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
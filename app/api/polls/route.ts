import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'
import { createServiceClient } from '@/lib/supabase/server'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const { question, options, fingerprint, embedding: existingEmbedding } = await req.json()

    if (!question || !options || !fingerprint) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    if (!Array.isArray(options) || options.length < 2 || options.length > 5) {
      return NextResponse.json({ error: 'Need between 2 and 5 options' }, { status: 400 })
    }

    const cleanOptions = options.map((o: string) => o.trim()).filter(Boolean)
    if (cleanOptions.length < 2) {
      return NextResponse.json({ error: 'Options cannot be empty' }, { status: 400 })
    }

    // Use existing embedding if passed from match route, otherwise generate
    let embedding = existingEmbedding
    if (!embedding) {
      const embeddingRes = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: question.trim(),
      })
      embedding = embeddingRes.data[0].embedding
    }

    // Use service client to bypass RLS for poll creation
    const supabase = createServiceClient()

    // Insert poll
    const { data: poll, error: pollError } = await supabase
      .from('polls')
      .insert({
        question: question.trim(),
        creator_fp: fingerprint,
        embedding,
      })
      .select()
      .single()

    if (pollError || !poll) {
      console.error('Poll insert error:', pollError)
      return NextResponse.json({ error: 'Failed to create poll' }, { status: 500 })
    }

    // Insert options
    const optionRows = cleanOptions.map((text: string, i: number) => ({
      poll_id: poll.id,
      text,
      position: i,
    }))

    const { error: optionsError } = await supabase
      .from('options')
      .insert(optionRows)

    if (optionsError) {
      console.error('Options insert error:', optionsError)
      // Clean up the poll we just created
      await supabase.from('polls').delete().eq('id', poll.id)
      return NextResponse.json({ error: 'Failed to create options' }, { status: 500 })
    }

    return NextResponse.json({ poll_id: poll.id }, { status: 201 })

  } catch (err) {
    console.error('Create poll error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

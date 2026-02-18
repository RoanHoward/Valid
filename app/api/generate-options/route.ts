import { NextRequest, NextResponse } from 'next/server'
import OpenAI from 'openai'

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

export async function POST(req: NextRequest) {
  try {
    const { question } = await req.json()

    if (!question || typeof question !== 'string') {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 })
    }

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      max_tokens: 200,
      temperature: 0.7,
      messages: [
        {
          role: 'system',
          content: `You generate poll answer options. Given a question, return exactly 4 short, distinct answer options.
Rules:
- Each option is 2-6 words max
- Options must be meaningfully different from each other
- No numbering, no punctuation at the end
- Return ONLY a JSON array of strings, nothing else
Example output: ["Option one", "Option two", "Option three", "Option four"]`,
        },
        {
          role: 'user',
          content: question.trim(),
        },
      ],
    })

    const raw = completion.choices[0]?.message?.content?.trim()
    if (!raw) throw new Error('Empty response from OpenAI')

    // Parse the JSON array
    const options: string[] = JSON.parse(raw)

    if (!Array.isArray(options) || options.length < 2) {
      throw new Error('Invalid options format')
    }

    return NextResponse.json({ options: options.slice(0, 4) })

  } catch (err) {
    console.error('Generate options error:', err)
    return NextResponse.json({ error: 'Failed to generate options' }, { status: 500 })
  }
}

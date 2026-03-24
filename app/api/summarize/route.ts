/**
 * Content Summarization API
 * Uses Groq for fast AI-powered text summarization
 */

import { createGroq } from '@ai-sdk/groq'
import { generateText } from 'ai'

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
})

export async function POST(request: Request) {
  try {
    const { content, style = 'concise' } = await request.json()

    if (!content || typeof content !== 'string') {
      return Response.json(
        { error: 'Content parameter required' },
        { status: 400 }
      )
    }

    if (content.length < 100) {
      return Response.json({
        summary: content,
        bullets: [content],
        keypoints: [],
      })
    }

    const prompt =
      style === 'bullet'
        ? `Summarize the following content as a concise bullet-point list. Return ONLY the bullet points, one per line, without numbering or markdown formatting.

Content:
${content}`
        : `Summarize the following content in 2-3 sentences. Be concise and capture the key information.

Content:
${content}`

    const { text } = await generateText({
      model: groq('llama-3.3-70b-versatile'),
      prompt,
      temperature: 0.5,
      maxTokens: 256,
    })

    // Parse bullets if requested
    const bullets =
      style === 'bullet'
        ? text
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0)
        : []

    return Response.json({
      summary: style === 'bullet' ? bullets.join(' ') : text,
      bullets,
      keypoints: extractKeypoints(text),
    })
  } catch (error) {
    console.error('[Summarize Error]', error)
    const message = error instanceof Error ? error.message : 'Failed to summarize content'

    return Response.json(
      { error: message },
      { status: 500 }
    )
  }
}

function extractKeypoints(text: string): string[] {
  // Simple keyword extraction - in production use more sophisticated NLP
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .filter(w => w.length > 5)

  const keywordCounts = new Map<string, number>()

  for (const word of words) {
    if (!isStopword(word)) {
      keywordCounts.set(word, (keywordCounts.get(word) || 0) + 1)
    }
  }

  return Array.from(keywordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([word]) => word)
}

const stopwords = new Set([
  'the',
  'and',
  'are',
  'but',
  'can',
  'for',
  'from',
  'has',
  'have',
  'his',
  'how',
  'its',
  'not',
  'our',
  'out',
  'she',
  'that',
  'was',
  'will',
  'with',
  'you',
])

function isStopword(word: string): boolean {
  return stopwords.has(word)
}

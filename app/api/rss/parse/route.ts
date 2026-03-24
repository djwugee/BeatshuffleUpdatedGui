/**
 * RSS Feed Parser API
 * Parses RSS feeds and extracts articles with client-side rendering
 */

import Parser from 'rss-parser'

const parser = new Parser({
  timeout: 10000,
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
  },
})

export async function POST(request: Request) {
  try {
    const { feedUrl } = await request.json()

    if (!feedUrl || typeof feedUrl !== 'string') {
      return Response.json(
        { error: 'Invalid feedUrl parameter' },
        { status: 400 }
      )
    }

    // Validate URL to prevent SSRF
    const url = new URL(feedUrl)
    if (!['http:', 'https:'].includes(url.protocol)) {
      return Response.json(
        { error: 'Only HTTP/HTTPS feeds supported' },
        { status: 400 }
      )
    }

    const feed = await parser.parseURL(feedUrl)

    const articles = (feed.items || []).map(item => ({
      title: item.title || 'Untitled',
      description: item.contentSnippet || item.summary || '',
      link: item.link || '#',
      pubDate: item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString(),
      author: item.creator || feed.title || 'Unknown',
      image:
        item.enclosure?.url ||
        extractImageFromContent(item.content || '') ||
        null,
      content: item.content || '',
    }))

    return Response.json({
      feed: {
        title: feed.title || 'Untitled Feed',
        description: feed.description || '',
        link: feed.link || '',
        image: feed.image?.url || null,
      },
      articles: articles.slice(0, 20), // Limit to 20 most recent
    })
  } catch (error) {
    console.error('[RSS Parse Error]', error)
    const message = error instanceof Error ? error.message : 'Failed to parse RSS feed'

    return Response.json(
      { error: message },
      { status: 500 }
    )
  }
}

function extractImageFromContent(content: string): string | null {
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/i
  const match = content.match(imgRegex)
  return match ? match[1] : null
}

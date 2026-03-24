/**
 * Article Detail Component
 * Full article view with AI-powered summary
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Zap, Loader2, ExternalLink } from 'lucide-react'
import useSWR from 'swr'

interface Article {
  title: string
  description: string
  link: string
  pubDate: string
  author: string
  image: string | null
  content: string
}

interface ArticleDetailProps {
  article: Article
  onBack: () => void
}

interface SummaryResult {
  summary: string
  bullets: string[]
  keypoints: string[]
}

export function ArticleDetail({ article, onBack }: ArticleDetailProps) {
  const [summaryStyle, setSummaryStyle] = useState<'concise' | 'bullet'>('concise')

  const { data: summaryData, isLoading } = useSWR(
    article.content
      ? ['/api/summarize', article.content, summaryStyle]
      : null,
    () =>
      fetch('/api/summarize', {
        method: 'POST',
        body: JSON.stringify({
          content: article.content || article.description,
          style: summaryStyle,
        }),
      }).then(r => r.json())
  )

  const summary: SummaryResult | null = summaryData || null

  return (
    <div className="flex-1 flex flex-col min-h-0 gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">{article.title}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {article.author} • {new Date(article.pubDate).toLocaleDateString()}
          </p>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto gap-4 grid grid-cols-2">
        {/* Article */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Article</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {article.image && (
              <img
                src={article.image}
                alt={article.title}
                className="w-full h-48 object-cover rounded-lg"
              />
            )}
            <div className="prose prose-invert max-w-none prose-sm">
              <p>{article.description}</p>
              {article.content && (
                <div
                  dangerouslySetInnerHTML={{
                    __html: article.content.slice(0, 500) + '...',
                  }}
                />
              )}
            </div>
            <Button variant="outline" className="w-full gap-2">
              <ExternalLink className="h-4 w-4" />
              Read Full Article
            </Button>
          </CardContent>
        </Card>

        {/* Summary */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="h-4 w-4 text-accent" />
                AI Summary
              </CardTitle>
              <div className="flex gap-1">
                <button
                  onClick={() => setSummaryStyle('concise')}
                  className={`px-2 py-1 rounded text-xs transition ${
                    summaryStyle === 'concise'
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-secondary hover:bg-secondary/80'
                  }`}
                >
                  Concise
                </button>
                <button
                  onClick={() => setSummaryStyle('bullet')}
                  className={`px-2 py-1 rounded text-xs transition ${
                    summaryStyle === 'bullet'
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-secondary hover:bg-secondary/80'
                  }`}
                >
                  Bullets
                </button>
              </div>
            </div>
            <CardDescription>AI-generated overview of article</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
              </div>
            ) : summary ? (
              <>
                {summaryStyle === 'concise' ? (
                  <p className="text-sm leading-relaxed">{summary.summary}</p>
                ) : (
                  <ul className="space-y-2">
                    {summary.bullets.map((bullet, idx) => (
                      <li key={idx} className="flex gap-2 text-sm">
                        <span className="text-accent flex-shrink-0">•</span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {summary.keypoints.length > 0 && (
                  <div className="pt-4 border-t border-border">
                    <h4 className="font-semibold text-sm mb-2">Key Points</h4>
                    <div className="flex flex-wrap gap-2">
                      {summary.keypoints.map((point, idx) => (
                        <Badge key={idx} variant="secondary">
                          {point}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

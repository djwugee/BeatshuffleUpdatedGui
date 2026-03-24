/**
 * News & Content Module
 * RSS feed parsing with AI-powered summarization
 */

'use client'

import { useState } from 'react'
import { FeedSelector } from '@/components/news/feed-selector'
import { ArticleList } from '@/components/news/article-list'
import { ArticleDetail } from '@/components/news/article-detail'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Zap, Newspaper, RefreshCw } from 'lucide-react'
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

interface Feed {
  title: string
  description: string
  link: string
  image: string | null
}

export default function NewsPage() {
  const [selectedFeedUrl, setSelectedFeedUrl] = useState<string>('')
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null)

  const { data, isLoading, error, mutate } = useSWR(
    selectedFeedUrl
      ? ['/api/rss/parse', selectedFeedUrl]
      : null,
    () =>
      fetch('/api/rss/parse', {
        method: 'POST',
        body: JSON.stringify({ feedUrl: selectedFeedUrl }),
      }).then(r => r.json())
  )

  const defaultFeeds = [
    {
      name: 'Tech News - HackerNews',
      url: 'https://news.ycombinator.com/rss',
    },
    {
      name: 'AI - OpenAI Blog',
      url: 'https://openai.com/blog/feed.xml',
    },
    {
      name: 'Research - ArXiv AI',
      url: 'http://arxiv.org/rss/cs.AI',
    },
    {
      name: 'Dev - Dev.to',
      url: 'https://dev.to/feed',
    },
  ]

  const feed: Feed | null = data?.feed || null
  const articles: Article[] = data?.articles || []

  return (
    <div className="flex h-full gap-6 bg-background p-6 overflow-hidden">
      {/* Sidebar */}
      <div className="w-80 flex flex-col gap-4 overflow-y-auto">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Newspaper className="h-5 w-5 text-accent" />
            <h2 className="font-semibold">RSS Feeds</h2>
          </div>

          <FeedSelector
            feeds={defaultFeeds}
            selectedUrl={selectedFeedUrl}
            onSelectFeed={setSelectedFeedUrl}
            isLoading={isLoading}
          />

          <div className="mt-4 pt-4 border-t border-border">
            <label className="text-sm font-medium block mb-2">Custom Feed URL</label>
            <div className="flex gap-2">
              <input
                type="url"
                placeholder="https://example.com/feed"
                className="flex-1 px-3 py-2 rounded-lg bg-secondary border border-secondary-foreground/20 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
                onKeyPress={e => {
                  if (e.key === 'Enter') {
                    const url = (e.target as HTMLInputElement).value
                    if (url) setSelectedFeedUrl(url)
                  }
                }}
              />
            </div>
          </div>

          {selectedFeedUrl && (
            <Button
              variant="outline"
              size="sm"
              className="w-full mt-4 gap-2"
              onClick={() => mutate()}
              disabled={isLoading}
            >
              <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          )}
        </Card>

        {feed && (
          <Card className="p-4">
            <h3 className="font-semibold text-sm mb-2">{feed.title}</h3>
            <p className="text-xs text-muted-foreground">{feed.description}</p>
            {feed.image && (
              <img
                src={feed.image}
                alt={feed.title}
                className="mt-3 rounded-lg w-full h-24 object-cover"
              />
            )}
          </Card>
        )}

        {error && (
          <Card className="p-4 bg-destructive/10 border-destructive/20">
            <p className="text-sm text-destructive">
              {error?.message || 'Failed to load feed'}
            </p>
          </Card>
        )}
      </div>

      {/* Main Content */}
      {selectedArticle ? (
        <ArticleDetail
          article={selectedArticle}
          onBack={() => setSelectedArticle(null)}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center space-y-4">
                <div className="flex justify-center">
                  <div className="relative w-12 h-12">
                    <div className="absolute inset-0 rounded-full border-2 border-secondary"></div>
                    <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-accent animate-spin"></div>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">Loading articles...</p>
              </div>
            </div>
          ) : articles.length > 0 ? (
            <ArticleList
              articles={articles}
              onSelectArticle={setSelectedArticle}
            />
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center space-y-4">
                <div className="flex justify-center">
                  <div className="w-12 h-12 rounded-lg bg-accent/20 flex items-center justify-center">
                    <Zap className="h-6 w-6 text-accent" />
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">
                  Select a feed to load articles
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

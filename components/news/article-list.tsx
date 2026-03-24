/**
 * Article List Component
 */

'use client'

import { Card } from '@/components/ui/card'
import { formatDistanceToNow } from 'date-fns'
import { ExternalLink } from 'lucide-react'

interface Article {
  title: string
  description: string
  link: string
  pubDate: string
  author: string
  image: string | null
}

interface ArticleListProps {
  articles: Article[]
  onSelectArticle: (article: Article) => void
}

export function ArticleList({ articles, onSelectArticle }: ArticleListProps) {
  return (
    <div className="overflow-y-auto flex-1 space-y-3">
      {articles.map((article, idx) => (
        <Card
          key={idx}
          className="p-4 cursor-pointer hover:bg-secondary/50 transition"
          onClick={() => onSelectArticle(article)}
        >
          <div className="flex gap-4">
            {article.image && (
              <img
                src={article.image}
                alt={article.title}
                className="w-20 h-20 object-cover rounded flex-shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-sm line-clamp-2 mb-1">
                {article.title}
              </h3>
              <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                {article.description}
              </p>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <div>
                  <span>{article.author}</span>
                  <span className="mx-1">•</span>
                  <span>
                    {formatDistanceToNow(new Date(article.pubDate), { addSuffix: true })}
                  </span>
                </div>
                <ExternalLink className="h-3 w-3" />
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

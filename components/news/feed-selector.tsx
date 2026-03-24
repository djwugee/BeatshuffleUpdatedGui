/**
 * Feed Selector Component
 */

'use client'

import { Button } from '@/components/ui/button'

interface FeedSelectorProps {
  feeds: Array<{ name: string; url: string }>
  selectedUrl: string
  onSelectFeed: (url: string) => void
  isLoading: boolean
}

export function FeedSelector({
  feeds,
  selectedUrl,
  onSelectFeed,
  isLoading,
}: FeedSelectorProps) {
  return (
    <div className="space-y-2">
      {feeds.map(feed => (
        <Button
          key={feed.url}
          variant={selectedUrl === feed.url ? 'default' : 'outline'}
          className="w-full justify-start text-left h-auto p-3"
          onClick={() => onSelectFeed(feed.url)}
          disabled={isLoading}
        >
          <div className="flex flex-col gap-1">
            <span className="font-medium text-sm">{feed.name}</span>
            <span className="text-xs opacity-60">{feed.url.replace(/^https?:\/\//, '')}</span>
          </div>
        </Button>
      ))}
    </div>
  )
}

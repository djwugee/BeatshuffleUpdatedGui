/**
 * Chat Input Component
 * Input form with message submission
 */

'use client'

import { Button } from '@/components/ui/button'
import { Send, Loader2 } from 'lucide-react'
import { FormEvent } from 'react'

interface ChatInputProps {
  input: string
  handleInputChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void
  handleSubmit: (e: FormEvent<HTMLFormElement>) => void
  isLoading: boolean
}

export function ChatInput({
  input,
  handleInputChange,
  handleSubmit,
  isLoading,
}: ChatInputProps) {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      handleSubmit(e as any)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-3">
      <textarea
        value={input}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        placeholder="Ask about audio processing, denoising, or workflows... (Ctrl+Enter to send)"
        className="flex-1 px-4 py-3 rounded-lg bg-secondary border border-secondary-foreground/20 text-foreground placeholder-muted-foreground resize-none max-h-32 focus:outline-none focus:ring-2 focus:ring-accent"
        rows={3}
        disabled={isLoading}
      />
      <Button
        type="submit"
        size="lg"
        disabled={!input.trim() || isLoading}
        className="gap-2 self-end"
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Send className="h-4 w-4" />
        )}
        {isLoading ? 'Sending' : 'Send'}
      </Button>
    </form>
  )
}

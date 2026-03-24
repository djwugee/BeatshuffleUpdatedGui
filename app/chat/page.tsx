/**
 * Chat Page - Real-time AI Chat Interface
 * Streaming responses with tool calling and conversation history
 */

'use client'

import { useChat } from 'ai/react'
import { useEffect, useRef } from 'react'
import { ChatMessage } from '@/components/chat/chat-message'
import { ChatInput } from '@/components/chat/chat-input'
import { Button } from '@/components/ui/button'
import { Scroll, Zap } from 'lucide-react'

export default function ChatPage() {
  const { messages, input, handleInputChange, handleSubmit, isLoading, error } = useChat({
    api: '/api/chat',
    maxSteps: 5,
  })

  const scrollRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Header */}
      <div className="border-b border-border bg-card/50 px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">AI Assistant</h1>
            <p className="text-sm text-muted-foreground">GPU-accelerated inference system</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="gap-2">
              <Scroll className="h-4 w-4" />
              Clear History
            </Button>
            <Button variant="outline" size="sm" className="gap-2">
              <Zap className="h-4 w-4" />
              Performance
            </Button>
          </div>
        </div>
      </div>

      {/* Messages Container */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-6 py-4 space-y-4"
      >
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <div className="text-center space-y-4">
              <div className="w-16 h-16 rounded-lg bg-accent/10 flex items-center justify-center mx-auto">
                <Zap className="h-8 w-8 text-accent" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground mb-2">
                  Welcome to AI Assistant
                </h2>
                <p className="text-sm text-muted-foreground max-w-md">
                  Ask me about audio processing, transcription, denoising, or GPU-accelerated
                  inference workflows.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-4">
                <button
                  onClick={() => handleInputChange({ target: { value: 'What audio formats do you support?' } } as any)}
                  className="p-3 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition text-sm text-left"
                >
                  <span className="font-medium">Audio Formats</span>
                  <p className="text-xs mt-1 opacity-75">Supported file types</p>
                </button>
                <button
                  onClick={() => handleInputChange({ target: { value: 'How does the GPU acceleration work?' } } as any)}
                  className="p-3 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition text-sm text-left"
                >
                  <span className="font-medium">GPU Acceleration</span>
                  <p className="text-xs mt-1 opacity-75">Technical details</p>
                </button>
                <button
                  onClick={() => handleInputChange({ target: { value: 'What is the current system load?' } } as any)}
                  className="p-3 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition text-sm text-left"
                >
                  <span className="font-medium">System Status</span>
                  <p className="text-xs mt-1 opacity-75">Resource usage</p>
                </button>
                <button
                  onClick={() => handleInputChange({ target: { value: 'Help me denoise my audio' } } as any)}
                  className="p-3 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 transition text-sm text-left"
                >
                  <span className="font-medium">Denoise Audio</span>
                  <p className="text-xs mt-1 opacity-75">Remove background noise</p>
                </button>
              </div>
            </div>
          </div>
        )}

        {messages.map((message, idx) => (
          <ChatMessage key={idx} message={message} />
        ))}

        {isLoading && messages.length > 0 && messages[messages.length - 1].role === 'user' && (
          <div className="flex gap-3 py-4">
            <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center flex-shrink-0 mt-1">
              <span className="w-2 h-2 bg-accent rounded-full animate-pulse"></span>
            </div>
            <div className="space-y-2 flex-1">
              <div className="h-4 w-3/4 bg-secondary rounded animate-pulse"></div>
              <div className="h-4 w-1/2 bg-secondary rounded animate-pulse"></div>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-3 text-sm text-destructive">
            Error: {error.message}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="border-t border-border bg-card/50 px-6 py-4">
        <ChatInput
          input={input}
          handleInputChange={handleInputChange}
          handleSubmit={handleSubmit}
          isLoading={isLoading}
        />
      </div>
    </div>
  )
}

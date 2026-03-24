/**
 * Chat Message Component
 * Renders user and assistant messages with tool results
 */

'use client'

import { Message } from 'ai'
import { Markdown } from './markdown'
import { ToolResult } from './tool-result'
import { MessageCircle, Zap } from 'lucide-react'

export function ChatMessage({ message }: { message: Message }) {
  const isUser = message.role === 'user'

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-1 ${
          isUser
            ? 'bg-primary/20 text-primary'
            : 'bg-accent/20 text-accent'
        }`}
      >
        {isUser ? (
          <MessageCircle className="h-4 w-4" />
        ) : (
          <Zap className="h-4 w-4" />
        )}
      </div>

      {/* Message Content */}
      <div className={`flex-1 max-w-2xl ${isUser ? 'text-right' : ''}`}>
        <div
          className={`rounded-lg px-4 py-3 inline-block ${
            isUser
              ? 'bg-primary text-primary-foreground'
              : 'bg-secondary text-secondary-foreground'
          }`}
        >
          <Markdown content={message.content} />
        </div>

        {/* Tool Invocations */}
        {message.toolInvocations && message.toolInvocations.length > 0 && (
          <div className={`mt-3 space-y-2 ${isUser ? 'flex flex-col items-end' : ''}`}>
            {message.toolInvocations.map((invocation, idx) => (
              <ToolResult key={idx} invocation={invocation} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

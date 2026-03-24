/**
 * Markdown Renderer
 * Renders markdown content with code highlighting
 */

'use client'

interface MarkdownProps {
  content: string
}

export function Markdown({ content }: MarkdownProps) {
  return (
    <div className="prose prose-invert max-w-none prose-sm">
      {/* Simple markdown parsing - in production use a library like react-markdown */}
      {content.split('\n').map((line, idx) => {
        // Code block
        if (line.startsWith('```')) {
          return null
        }

        // Headers
        if (line.startsWith('### ')) {
          return (
            <h3 key={idx} className="text-sm font-semibold mt-2">
              {line.substring(4)}
            </h3>
          )
        }

        if (line.startsWith('## ')) {
          return (
            <h2 key={idx} className="text-base font-semibold mt-3">
              {line.substring(3)}
            </h2>
          )
        }

        if (line.startsWith('# ')) {
          return (
            <h1 key={idx} className="text-lg font-bold mt-4">
              {line.substring(2)}
            </h1>
          )
        }

        // Bold and italic
        let processedLine = line
          .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
          .replace(/\*(.*?)\*/g, '<em>$1</em>')
          .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="underline">$1</a>')

        if (line.trim() === '') {
          return <br key={idx} />
        }

        return (
          <p key={idx} className="my-1">
            {processedLine}
          </p>
        )
      })}
    </div>
  )
}

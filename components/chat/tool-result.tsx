/**
 * Tool Result Component
 * Displays results from tool/function calls
 */

'use client'

import { ToolInvocation } from 'ai'
import { ChevronDown, Zap } from 'lucide-react'
import { useState } from 'react'

interface ToolResultProps {
  invocation: ToolInvocation
}

export function ToolResult({ invocation }: ToolResultProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="bg-secondary/50 border border-secondary-foreground/20 rounded-lg overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-2 flex items-center gap-2 hover:bg-secondary/75 transition text-left"
      >
        <Zap className="h-4 w-4 text-accent" />
        <span className="font-medium text-sm">{invocation.toolName}</span>
        <ChevronDown
          className={`h-4 w-4 ml-auto transition ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <div className="border-t border-secondary-foreground/10 px-4 py-3 bg-secondary/25">
          {invocation.state === 'result' ? (
            <div className="space-y-2 text-sm">
              <div className="font-mono text-xs bg-background rounded p-2 overflow-auto max-h-64">
                <pre>{JSON.stringify(invocation.result, null, 2)}</pre>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <div className="w-2 h-2 rounded-full bg-accent animate-pulse"></div>
              Executing tool...
            </div>
          )}
        </div>
      )}
    </div>
  )
}

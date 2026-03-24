/**
 * Workflow Monitor Component
 * Displays workflow execution status and step progress
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Play, Pause, RotateCcw, CheckCircle, AlertCircle, Clock } from 'lucide-react'

interface Workflow {
  id: string
  name: string
  steps: Array<{
    id: string
    type: string
    config: Record<string, any>
  }>
  status: 'idle' | 'running' | 'completed' | 'error'
  progress: number
  startTime?: number
  endTime?: number
}

interface WorkflowMonitorProps {
  workflow: Workflow
  onRun: (id: string) => void
}

export function WorkflowMonitor({ workflow, onRun }: WorkflowMonitorProps) {
  const getDuration = () => {
    if (!workflow.startTime) return null
    const endTime = workflow.endTime || Date.now()
    return ((endTime - workflow.startTime) / 1000).toFixed(2)
  }

  const stepProgress = Math.ceil((workflow.progress / 100) * workflow.steps.length)

  return (
    <div className="space-y-6 h-full overflow-y-auto">
      {/* Control Panel */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Execution Controls</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <Button
              onClick={() => onRun(workflow.id)}
              disabled={workflow.status === 'running'}
              className="gap-2"
            >
              <Play className="h-4 w-4" />
              Run
            </Button>
            <Button variant="outline" disabled={workflow.status !== 'running'}>
              <Pause className="h-4 w-4" />
            </Button>
            <Button variant="outline" disabled={workflow.status === 'running'}>
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground">Status</p>
              <Badge
                variant={
                  workflow.status === 'running'
                    ? 'default'
                    : workflow.status === 'completed'
                      ? 'outline'
                      : 'secondary'
                }
                className="capitalize mt-1"
              >
                {workflow.status}
              </Badge>
            </div>
            <div>
              <p className="text-muted-foreground">Duration</p>
              <p className="font-mono mt-1">{getDuration() || '-'} seconds</p>
            </div>
          </div>

          {workflow.status === 'running' && (
            <div>
              <p className="text-sm text-muted-foreground mb-2">
                Step {stepProgress} of {workflow.steps.length}
              </p>
              <div className="w-full h-3 bg-secondary rounded overflow-hidden">
                <div
                  className="h-full bg-accent transition-all"
                  style={{ width: `${workflow.progress}%` }}
                ></div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {workflow.progress.toFixed(0)}% complete
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Workflow Steps */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workflow Steps</CardTitle>
          <CardDescription>{workflow.steps.length} steps in pipeline</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {workflow.steps.map((step, idx) => {
            const isCompleted =
              workflow.status === 'completed' || idx < stepProgress
            const isRunning = idx === stepProgress && workflow.status === 'running'

            return (
              <div
                key={step.id}
                className={`p-3 rounded-lg border transition ${
                  isCompleted
                    ? 'bg-accent/10 border-accent/20'
                    : isRunning
                      ? 'bg-primary/10 border-primary/20'
                      : 'bg-secondary/20 border-secondary-foreground/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  {isCompleted ? (
                    <CheckCircle className="h-5 w-5 text-accent flex-shrink-0" />
                  ) : isRunning ? (
                    <div className="h-5 w-5 rounded-full border-2 border-primary border-r-transparent animate-spin"></div>
                  ) : (
                    <Clock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">{step.type}</p>
                    {Object.keys(step.config).length > 0 && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {JSON.stringify(step.config)}
                      </p>
                    )}
                  </div>

                  <Badge variant="secondary">{idx + 1}</Badge>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Output/Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Execution Log</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-background rounded p-3 font-mono text-xs space-y-2 h-48 overflow-y-auto">
            <div className="text-muted-foreground">
              <span className="text-green-500">[✓]</span> Workflow initialized
            </div>
            {workflow.status === 'running' && (
              <>
                <div className="text-muted-foreground">
                  <span className="text-yellow-500">[→]</span> Step {stepProgress} executing...
                </div>
                <div className="text-muted-foreground animate-pulse">
                  <span className="text-blue-500">[◉]</span> Processing...
                </div>
              </>
            )}
            {workflow.status === 'completed' && (
              <div className="text-muted-foreground">
                <span className="text-green-500">[✓]</span> Workflow completed in{' '}
                {getDuration()}s
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

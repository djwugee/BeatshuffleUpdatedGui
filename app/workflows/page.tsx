/**
 * Workflow Dashboard
 * Manage and monitor AI inference workflows with performance metrics
 */

'use client'

import { useState, useEffect } from 'react'
import { PerformanceMetrics } from '@/components/workflow/performance-metrics'
import { WorkflowBuilder } from '@/components/workflow/workflow-builder'
import { WorkflowMonitor } from '@/components/workflow/workflow-monitor'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Activity, Zap, Gauge, Plus } from 'lucide-react'
import { getInferenceCoordinator } from '@/lib/inference/coordinator'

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

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([
    {
      id: 'wf-1',
      name: 'Audio Enhancement Pipeline',
      steps: [
        { id: 's1', type: 'LOAD_AUDIO', config: {} },
        { id: 's2', type: 'ESTIMATE_NOISE', config: {} },
        { id: 's3', type: 'SPECTRAL_SUBTRACTION', config: { factor: 1.5 } },
        { id: 's4', type: 'NORMALIZE', config: { targetDb: -20 } },
        { id: 's5', type: 'EXPORT', config: {} },
      ],
      status: 'idle',
      progress: 0,
    },
    {
      id: 'wf-2',
      name: 'Real-time Processing',
      steps: [
        { id: 's1', type: 'STREAM_INPUT', config: {} },
        { id: 's2', type: 'FFT', config: { size: 2048 } },
        { id: 's3', type: 'FILTER', config: {} },
        { id: 's4', type: 'IFFT', config: {} },
        { id: 's5', type: 'STREAM_OUTPUT', config: {} },
      ],
      status: 'idle',
      progress: 0,
    },
  ])

  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(workflows[0])
  const [metrics, setMetrics] = useState<any>(null)

  useEffect(() => {
    const updateMetrics = async () => {
      const coordinator = await getInferenceCoordinator()
      const stats = coordinator.getPerformanceStats()
      setMetrics(stats)
    }

    const interval = setInterval(updateMetrics, 2000)
    updateMetrics()

    return () => clearInterval(interval)
  }, [])

  const handleRunWorkflow = (id: string) => {
    setWorkflows(workflows.map(wf => {
      if (wf.id === id) {
        const updatedWf = {
          ...wf,
          status: 'running' as const,
          progress: 0,
          startTime: Date.now(),
        }

        // Simulate progress
        let progress = 0
        const progressInterval = setInterval(() => {
          progress += Math.random() * 30
          if (progress >= 100) {
            progress = 100
            clearInterval(progressInterval)

            setWorkflows(w =>
              w.map(x =>
                x.id === id
                  ? {
                      ...x,
                      status: 'completed' as const,
                      progress: 100,
                      endTime: Date.now(),
                    }
                  : x
              )
            )
          } else {
            setWorkflows(w =>
              w.map(x =>
                x.id === id ? { ...x, progress } : x
              )
            )
          }
        }, 500)

        return updatedWf
      }
      return wf
    }))
  }

  return (
    <div className="flex h-full flex-col gap-6 bg-background p-6 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Activity className="h-8 w-8 text-accent" />
            Workflow Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage and monitor AI inference pipelines
          </p>
        </div>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          New Workflow
        </Button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        <Tabs defaultValue="monitor" className="h-full flex flex-col">
          <TabsList className="w-full grid w-full grid-cols-3">
            <TabsTrigger value="monitor" className="gap-2">
              <Activity className="h-4 w-4" />
              Monitor
            </TabsTrigger>
            <TabsTrigger value="builder" className="gap-2">
              <Zap className="h-4 w-4" />
              Builder
            </TabsTrigger>
            <TabsTrigger value="performance" className="gap-2">
              <Gauge className="h-4 w-4" />
              Performance
            </TabsTrigger>
          </TabsList>

          {/* Monitor Tab */}
          <TabsContent value="monitor" className="flex-1 overflow-hidden">
            <div className="grid grid-cols-3 gap-4 h-full overflow-hidden">
              {/* Workflow List */}
              <div className="overflow-y-auto space-y-3">
                {workflows.map(wf => (
                  <Card
                    key={wf.id}
                    className={`p-4 cursor-pointer transition ${
                      selectedWorkflow?.id === wf.id
                        ? 'ring-2 ring-accent'
                        : 'hover:bg-secondary/50'
                    }`}
                    onClick={() => setSelectedWorkflow(wf)}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-sm">{wf.name}</h3>
                        <Badge
                          variant={
                            wf.status === 'running'
                              ? 'default'
                              : wf.status === 'completed'
                                ? 'outline'
                                : 'secondary'
                          }
                          className="capitalize"
                        >
                          {wf.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{wf.steps.length} steps</p>
                      {wf.status === 'running' && (
                        <div className="w-full h-2 bg-secondary rounded overflow-hidden mt-2">
                          <div
                            className="h-full bg-accent transition-all"
                            style={{ width: `${wf.progress}%` }}
                          ></div>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>

              {/* Workflow Monitor */}
              {selectedWorkflow && (
                <div className="col-span-2 overflow-hidden">
                  <WorkflowMonitor
                    workflow={selectedWorkflow}
                    onRun={handleRunWorkflow}
                  />
                </div>
              )}
            </div>
          </TabsContent>

          {/* Builder Tab */}
          <TabsContent value="builder" className="flex-1 overflow-hidden">
            {selectedWorkflow && (
              <WorkflowBuilder workflow={selectedWorkflow} />
            )}
          </TabsContent>

          {/* Performance Tab */}
          <TabsContent value="performance" className="flex-1 overflow-hidden">
            <PerformanceMetrics metrics={metrics} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

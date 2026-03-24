/**
 * Workflow Builder Component
 * Visual workflow pipeline editor
 */

'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ArrowRight, Plus, Trash2, Settings } from 'lucide-react'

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
}

interface WorkflowBuilderProps {
  workflow: Workflow
}

const stepTypes = [
  { id: 'LOAD_AUDIO', name: 'Load Audio', category: 'Input' },
  { id: 'STREAM_INPUT', name: 'Stream Input', category: 'Input' },
  { id: 'ESTIMATE_NOISE', name: 'Estimate Noise', category: 'Analysis' },
  { id: 'FFT', name: 'FFT Transform', category: 'DSP' },
  { id: 'IFFT', name: 'Inverse FFT', category: 'DSP' },
  { id: 'SPECTRAL_SUBTRACTION', name: 'Spectral Subtraction', category: 'Processing' },
  { id: 'WIENER_FILTER', name: 'Wiener Filter', category: 'Processing' },
  { id: 'NORMALIZE', name: 'Normalize', category: 'Processing' },
  { id: 'FILTER', name: 'Apply Filter', category: 'Processing' },
  { id: 'EXPORT', name: 'Export Audio', category: 'Output' },
  { id: 'STREAM_OUTPUT', name: 'Stream Output', category: 'Output' },
]

export function WorkflowBuilder({ workflow }: WorkflowBuilderProps) {
  return (
    <div className="grid grid-cols-3 gap-6 h-full overflow-hidden">
      {/* Available Steps */}
      <Card className="overflow-auto">
        <CardHeader>
          <CardTitle className="text-base">Available Steps</CardTitle>
          <CardDescription>Drag to add to workflow</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {Array.from(new Set(stepTypes.map(s => s.category))).map(category => (
            <div key={category}>
              <p className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">
                {category}
              </p>
              <div className="space-y-2">
                {stepTypes
                  .filter(s => s.category === category)
                  .map(step => (
                    <div
                      key={step.id}
                      draggable
                      className="p-2 bg-secondary rounded cursor-move hover:bg-secondary/80 transition"
                      onDragStart={e => {
                        e.dataTransfer?.setData('step-type', step.id)
                      }}
                    >
                      <p className="text-sm font-medium">{step.name}</p>
                      <Badge variant="outline" className="text-xs mt-1">
                        {step.id}
                      </Badge>
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Pipeline Visualization */}
      <div className="col-span-2 overflow-auto">
        <Card className="h-full">
          <CardHeader>
            <CardTitle className="text-base">{workflow.name}</CardTitle>
            <CardDescription>{workflow.steps.length} steps</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {workflow.steps.length === 0 ? (
                <div className="flex items-center justify-center h-64 text-muted-foreground">
                  Drag steps here to build workflow
                </div>
              ) : (
                <>
                  {workflow.steps.map((step, idx) => (
                    <div key={step.id}>
                      {/* Step Card */}
                      <div className="bg-secondary/50 border border-secondary-foreground/20 rounded-lg p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Badge>{idx + 1}</Badge>
                              <h4 className="font-semibold text-sm">{step.type}</h4>
                            </div>
                            {Object.keys(step.config).length > 0 && (
                              <div className="space-y-1 mt-2">
                                {Object.entries(step.config).map(([key, value]) => (
                                  <p key={key} className="text-xs text-muted-foreground font-mono">
                                    <span className="text-accent">{key}</span>: {String(value)}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex gap-1">
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <Settings className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </div>

                      {/* Arrow */}
                      {idx < workflow.steps.length - 1 && (
                        <div className="flex justify-center py-2">
                          <ArrowRight className="h-4 w-4 text-muted-foreground rotate-90" />
                        </div>
                      )}
                    </div>
                  ))}

                  {/* Add Step Button */}
                  <Button variant="dashed" className="w-full gap-2 mt-4">
                    <Plus className="h-4 w-4" />
                    Add Step
                  </Button>
                </>
              )}
            </div>

            {/* Configuration Panel */}
            {workflow.steps.length > 0 && (
              <div className="mt-6 pt-6 border-t border-border space-y-4">
                <h4 className="font-semibold text-sm">Workflow Configuration</h4>
                <div className="space-y-3">
                  <div>
                    <label className="text-sm font-medium block mb-1">Execution Mode</label>
                    <select className="w-full px-3 py-2 rounded-lg bg-secondary border border-secondary-foreground/20 text-sm">
                      <option>Sequential</option>
                      <option>Parallel</option>
                      <option>Hybrid</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium block mb-1">Processing Backend</label>
                    <select className="w-full px-3 py-2 rounded-lg bg-secondary border border-secondary-foreground/20 text-sm">
                      <option>Auto (GPU/CPU)</option>
                      <option>GPU Only</option>
                      <option>CPU Only</option>
                    </select>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

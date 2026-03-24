/**
 * Denoise Panel
 * GPU-accelerated denoising with controls and comparison
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { Badge } from '@/components/ui/badge'
import { AudioWaveform } from './audio-waveform'
import { getInferenceCoordinator } from '@/lib/inference/coordinator'
import { Zap, Play, AlertCircle } from 'lucide-react'

interface DenoisePanelProps {
  audioData: Float32Array | null
  processedData: Float32Array | null
  isProcessing: boolean
  onProcessingChange: (isProcessing: boolean) => void
  onProcessed: (data: Float32Array) => void
}

export function DenoisePanel({
  audioData,
  processedData,
  isProcessing,
  onProcessingChange,
  onProcessed,
}: DenoisePanelProps) {
  const [denoiseStrength, setDenoiseStrength] = useState(1.0)
  const [method, setMethod] = useState<'spectral' | 'wiener'>('spectral')
  const [processingTime, setProcessingTime] = useState<number | null>(null)
  const [gpuAvailable, setGpuAvailable] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)

  useEffect(() => {
    // Check GPU availability
    const checkGPU = async () => {
      const coordinator = await getInferenceCoordinator()
      const stats = coordinator.getPerformanceStats()
      setGpuAvailable(stats && stats.length > 0)
    }
    checkGPU()
  }, [])

  const handleDenoise = async () => {
    if (!audioData) return

    onProcessingChange(true)
    const startTime = performance.now()

    try {
      const coordinator = await getInferenceCoordinator()

      // Estimate noise profile from first 0.5s of audio
      const noiseFrameSize = Math.floor(audioData.length * 0.1)
      const noiseProfile = audioData.slice(0, noiseFrameSize)

      const result = await coordinator.submit({
        id: `denoise-${Date.now()}`,
        type: 'SPECTRAL_SUBTRACTION',
        payload: {
          signal: audioData,
          noiseProfile,
          factor: denoiseStrength,
        },
      })

      const duration = performance.now() - startTime
      setProcessingTime(duration)

      if (result.result?.cleaned) {
        onProcessed(result.result.cleaned)
      }
    } catch (error) {
      console.error('[Denoise Error]', error)
    } finally {
      onProcessingChange(false)
    }
  }

  const methods = [
    {
      id: 'spectral',
      name: 'Spectral Subtraction',
      description: 'Fast, GPU-optimized noise reduction',
    },
    {
      id: 'wiener',
      name: 'Wiener Filter',
      description: 'Adaptive filtering for better quality',
    },
  ]

  return (
    <div className="grid grid-cols-3 gap-6 h-full overflow-hidden">
      {/* Controls */}
      <div className="space-y-4 overflow-y-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-4 w-4" />
              Denoising Controls
            </CardTitle>
            <CardDescription>GPU-accelerated audio enhancement</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Method Selection */}
            <div>
              <label className="text-sm font-medium mb-2 block">Algorithm</label>
              <div className="space-y-2">
                {methods.map(m => (
                  <button
                    key={m.id}
                    onClick={() => setMethod(m.id as any)}
                    className={`w-full p-3 rounded-lg text-left transition ${
                      method === m.id
                        ? 'bg-accent/20 border border-accent'
                        : 'bg-secondary border border-secondary-foreground/20 hover:border-secondary-foreground/40'
                    }`}
                  >
                    <div className="font-medium text-sm">{m.name}</div>
                    <div className="text-xs text-muted-foreground mt-1">{m.description}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Strength Slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium">Denoising Strength</label>
                <Badge variant="outline">{(denoiseStrength * 100).toFixed(0)}%</Badge>
              </div>
              <Slider
                value={[denoiseStrength]}
                onValueChange={([value]) => setDenoiseStrength(value)}
                min={0}
                max={2}
                step={0.1}
                disabled={isProcessing}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground mt-2">
                Higher values = more aggressive noise reduction
              </p>
            </div>

            {/* Status */}
            <div className="bg-secondary/50 p-3 rounded-lg space-y-2">
              <div className="flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full ${
                    gpuAvailable ? 'bg-green-500' : 'bg-yellow-500'
                  }`}
                ></div>
                <span className="text-sm">
                  {gpuAvailable ? 'GPU Available' : 'CPU Fallback Active'}
                </span>
              </div>
              {processingTime && (
                <div className="text-xs text-muted-foreground">
                  Last processed in {processingTime.toFixed(0)}ms
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-2">
              <Button
                onClick={handleDenoise}
                disabled={isProcessing || !audioData}
                className="w-full gap-2"
              >
                <Zap className="h-4 w-4" />
                {isProcessing ? 'Processing...' : 'Denoise Audio'}
              </Button>
              {processedData && (
                <Button variant="outline" className="w-full gap-2">
                  <Play className="h-4 w-4" />
                  Preview Result
                </Button>
              )}
            </div>

            {/* Info */}
            <div className="bg-accent/10 border border-accent/20 rounded-lg p-3 space-y-2">
              <div className="flex gap-2 text-xs">
                <AlertCircle className="h-4 w-4 text-accent flex-shrink-0 mt-0.5" />
                <div className="text-muted-foreground">
                  Noise profile is estimated from the first 10% of the audio
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Original Waveform */}
      <div className="min-h-0">
        <Card className="h-full flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Original</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 pb-0">
            {audioData && (
              <AudioWaveform
                data={audioData}
                isProcessed={false}
                currentTime={currentTime}
                onTimeChange={setCurrentTime}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Processed Waveform */}
      <div className="min-h-0">
        <Card className="h-full flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Denoised</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 pb-0">
            {processedData ? (
              <AudioWaveform
                data={processedData}
                isProcessed={true}
                currentTime={currentTime}
                onTimeChange={setCurrentTime}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-secondary/20 rounded-lg">
                <p className="text-sm text-muted-foreground">Run denoising to see results</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

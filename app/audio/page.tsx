/**
 * Audio Processing Page
 * GPU-accelerated denoising, analysis, and real-time visualization
 */

'use client'

import { useState, useRef, useEffect } from 'react'
import { AudioUploader } from '@/components/audio/audio-uploader'
import { AudioWaveform } from '@/components/audio/audio-waveform'
import { DenoisePanel } from '@/components/audio/denoise-panel'
import { AnalysisPanel } from '@/components/audio/analysis-panel'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Download, Music, Zap, BarChart3 } from 'lucide-react'

interface AudioState {
  file: File | null
  audioData: Float32Array | null
  processedData: Float32Array | null
  isProcessing: boolean
  error: string | null
}

export default function AudioPage() {
  const [audioState, setAudioState] = useState<AudioState>({
    file: null,
    audioData: null,
    processedData: null,
    isProcessing: false,
    error: null,
  })

  const audioContextRef = useRef<AudioContext | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  // Initialize Web Audio API
  useEffect(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
    }
  }, [])

  const handleFileUpload = async (file: File) => {
    try {
      setAudioState(prev => ({
        ...prev,
        file,
        isProcessing: true,
        error: null,
      }))

      const arrayBuffer = await file.arrayBuffer()
      const audioContext = audioContextRef.current!
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer)
      const audioData = audioBuffer.getChannelData(0)

      setDuration(audioBuffer.duration)
      setAudioState(prev => ({
        ...prev,
        audioData: new Float32Array(audioData),
        isProcessing: false,
      }))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load audio'
      setAudioState(prev => ({
        ...prev,
        error: message,
        isProcessing: false,
      }))
    }
  }

  const downloadAudio = async (data: Float32Array, filename: string) => {
    const audioContext = audioContextRef.current!
    const offlineContext = new (window.OfflineAudioContext || (window as any).webkitOfflineAudioContext)(
      1,
      data.length,
      audioContext.sampleRate
    )

    const source = offlineContext.createBuffer(1, data.length, audioContext.sampleRate)
    source.getChannelData(0).set(data)

    const audioBuffer = await offlineContext.startRendering()
    const wav = encodeWAV(audioBuffer)
    const blob = new Blob([wav], { type: 'audio/wav' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full flex-col gap-6 overflow-hidden bg-background p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Music className="h-8 w-8 text-accent" />
            Audio Processing
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            GPU-accelerated denoising and analysis
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden">
        {!audioState.audioData ? (
          <AudioUploader onFileUpload={handleFileUpload} isLoading={audioState.isProcessing} />
        ) : (
          <Tabs defaultValue="waveform" className="h-full flex flex-col">
            <TabsList className="w-full grid grid-cols-3 mb-4">
              <TabsTrigger value="waveform" className="gap-2">
                <Music className="h-4 w-4" />
                Waveform
              </TabsTrigger>
              <TabsTrigger value="denoise" className="gap-2">
                <Zap className="h-4 w-4" />
                Denoise
              </TabsTrigger>
              <TabsTrigger value="analysis" className="gap-2">
                <BarChart3 className="h-4 w-4" />
                Analysis
              </TabsTrigger>
            </TabsList>

            {/* Waveform Visualization */}
            <TabsContent value="waveform" className="flex-1 overflow-hidden">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>Original Waveform</CardTitle>
                  <CardDescription>
                    {audioState.file?.name || 'Loaded audio'} • {duration.toFixed(2)}s
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-full pb-0">
                  <AudioWaveform
                    data={audioState.audioData}
                    isProcessed={false}
                    currentTime={currentTime}
                    onTimeChange={setCurrentTime}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            {/* Denoising Panel */}
            <TabsContent value="denoise" className="flex-1 overflow-hidden">
              <DenoisePanel
                audioData={audioState.audioData}
                processedData={audioState.processedData}
                isProcessing={audioState.isProcessing}
                onProcessingChange={isProcessing =>
                  setAudioState(prev => ({ ...prev, isProcessing }))
                }
                onProcessed={processedData =>
                  setAudioState(prev => ({ ...prev, processedData }))
                }
              />
            </TabsContent>

            {/* Analysis Panel */}
            <TabsContent value="analysis" className="flex-1 overflow-hidden">
              <AnalysisPanel audioData={audioState.audioData} />
            </TabsContent>

            {/* Footer Actions */}
            <div className="mt-6 flex gap-3 justify-end border-t border-border pt-4">
              <Button variant="outline" onClick={() => setAudioState({
                file: null,
                audioData: null,
                processedData: null,
                isProcessing: false,
                error: null,
              })}>
                Load New File
              </Button>
              {audioState.processedData && (
                <Button
                  className="gap-2"
                  onClick={() =>
                    downloadAudio(
                      audioState.processedData!,
                      `denoised-${audioState.file?.name || 'audio'}`
                    )
                  }
                >
                  <Download className="h-4 w-4" />
                  Download Denoised
                </Button>
              )}
            </div>
          </Tabs>
        )}
      </div>

      {/* Error Display */}
      {audioState.error && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4 text-sm text-destructive">
          <p className="font-medium">Error</p>
          <p>{audioState.error}</p>
        </div>
      )}
    </div>
  )
}

/**
 * WAV file encoder
 */
function encodeWAV(audioBuffer: AudioBuffer): ArrayBuffer {
  const channelData = audioBuffer.getChannelData(0)
  const sampleRate = audioBuffer.sampleRate

  const wav = new Float32Array(channelData)
  const length = wav.length

  const sampleBits = 16
  const bytesPerSample = sampleBits / 8

  const headerByteCount = 44
  const dataLength = length * bytesPerSample
  const buffer = new ArrayBuffer(headerByteCount + dataLength)
  const view = new DataView(buffer)

  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i))
    }
  }

  // WAV Header
  writeString(0, 'RIFF')
  view.setUint32(4, headerByteCount + dataLength - 8, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, sampleBits, true)

  writeString(36, 'data')
  view.setUint32(40, dataLength, true)

  // PCM Data
  let offset = 44
  for (let i = 0; i < length; i++, offset += bytesPerSample) {
    const sample = Math.max(-1, Math.min(1, wav[i]))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
  }

  return buffer
}

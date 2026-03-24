/**
 * Audio Analysis Panel
 * Spectral analysis, peak detection, and audio metrics
 */

'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarChart3, TrendingUp } from 'lucide-react'
import {
  computeRMS,
  toDb,
  getMagnitudeSpectrum,
  spectralCentroid,
  detectPeaks,
  autocorrelation,
  createFFT,
  performFFT,
} from '@/lib/cpu/cpu-ops'

interface AudioMetrics {
  rms: number
  peakDb: number
  noiseFloor: number
  spectralCentroid: number
  peakCount: number
  estimatedPitch: number
}

interface AnalysisPanelProps {
  audioData: Float32Array
}

export function AnalysisPanel({ audioData }: AnalysisPanelProps) {
  const [metrics, setMetrics] = useState<AudioMetrics | null>(null)
  const [spectrum, setSpectrum] = useState<Float32Array | null>(null)

  useEffect(() => {
    if (!audioData) return

    // Compute metrics
    const rms = computeRMS(audioData)
    const peakDb = toDb(Math.max(...Array.from(audioData).map(Math.abs)))
    const noiseFloor = toDb(rms * 0.1)

    // FFT for spectral analysis
    const frameSize = 2048
    const fft = createFFT(frameSize)
    const frame = audioData.slice(0, frameSize)
    const { real, imag } = performFFT(fft, frame)
    const mag = getMagnitudeSpectrum(real, imag)
    setSpectrum(mag)

    const centroid = spectralCentroid(mag, 44100)

    // Peak detection
    const peaks = detectPeaks(audioData, rms * 2)

    // Simple pitch estimation via autocorrelation
    const minPeriod = Math.floor(44100 / 500) // 500 Hz max
    const maxPeriod = Math.floor(44100 / 50) // 50 Hz min
    const acf = autocorrelation(audioData, Math.min(maxPeriod, audioData.length))
    let pitchPeriod = minPeriod
    for (let i = minPeriod; i < Math.min(maxPeriod, acf.length); i++) {
      if (acf[i] > acf[pitchPeriod]) {
        pitchPeriod = i
      }
    }
    const pitch = 44100 / pitchPeriod

    setMetrics({
      rms,
      peakDb,
      noiseFloor,
      spectralCentroid: centroid,
      peakCount: peaks.length,
      estimatedPitch: pitch,
    })
  }, [audioData])

  if (!metrics) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Analyzing audio...</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-4 overflow-y-auto">
      {/* Peak Level */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Peak Level</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold text-accent">{metrics.peakDb.toFixed(1)} dB</div>
          <div className="w-full h-2 bg-secondary rounded overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-green-500 to-red-500"
              style={{
                width: `${Math.min(100, (metrics.peakDb + 20) / 40) * 100}%`,
              }}
            ></div>
          </div>
          <p className="text-xs text-muted-foreground">Maximum amplitude in dB</p>
        </CardContent>
      </Card>

      {/* RMS Level */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">RMS Level</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold text-primary">
            {toDb(metrics.rms).toFixed(1)} dB
          </div>
          <div className="text-sm text-muted-foreground">Linear: {metrics.rms.toFixed(4)}</div>
          <p className="text-xs text-muted-foreground">Average signal level</p>
        </CardContent>
      </Card>

      {/* Noise Floor */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Noise Floor</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold text-yellow-500">
            {metrics.noiseFloor.toFixed(1)} dB
          </div>
          <div className="text-sm text-muted-foreground">
            SNR: {(metrics.peakDb - metrics.noiseFloor).toFixed(1)} dB
          </div>
          <p className="text-xs text-muted-foreground">Estimated background noise</p>
        </CardContent>
      </Card>

      {/* Spectral Centroid */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Spectral Centroid</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold text-blue-500">
            {(metrics.spectralCentroid / 1000).toFixed(1)} kHz
          </div>
          <p className="text-xs text-muted-foreground">Center of mass of frequency spectrum</p>
        </CardContent>
      </Card>

      {/* Peak Count */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4" />
            Peaks Detected
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold">{metrics.peakCount}</div>
          <p className="text-xs text-muted-foreground">
            Transient events above noise floor
          </p>
        </CardContent>
      </Card>

      {/* Estimated Pitch */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Estimated Pitch</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="text-3xl font-bold">{Math.round(metrics.estimatedPitch)} Hz</div>
          <Badge variant="outline" className="w-fit">
            {getPitchNote(metrics.estimatedPitch)}
          </Badge>
          <p className="text-xs text-muted-foreground">Fundamental frequency estimate</p>
        </CardContent>
      </Card>

      {/* Frequency Distribution */}
      <Card className="col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            Frequency Spectrum
          </CardTitle>
          <CardDescription>Power distribution across frequency bands</CardDescription>
        </CardHeader>
        <CardContent>
          {spectrum && <SpectrumVisualization spectrum={spectrum} />}
        </CardContent>
      </Card>
    </div>
  )
}

/**
 * Spectrum visualization component
 */
function SpectrumVisualization({ spectrum }: { spectrum: Float32Array }) {
  const bands = 32 // Number of frequency bands to display
  const bandData: number[] = []

  for (let i = 0; i < bands; i++) {
    const startIdx = Math.floor((i / bands) * spectrum.length)
    const endIdx = Math.floor(((i + 1) / bands) * spectrum.length)
    let sum = 0

    for (let j = startIdx; j < endIdx; j++) {
      sum += spectrum[j] || 0
    }

    bandData.push((sum / (endIdx - startIdx)) / 1000) // Normalize
  }

  const maxValue = Math.max(...bandData)

  return (
    <div className="flex items-end gap-1 h-32">
      {bandData.map((value, idx) => (
        <div key={idx} className="flex-1 flex flex-col items-center">
          <div
            className="w-full rounded-t bg-gradient-to-t from-accent to-accent/50 transition"
            style={{
              height: `${(value / maxValue) * 100}%`,
            }}
          ></div>
        </div>
      ))}
    </div>
  )
}

/**
 * Convert frequency to note name
 */
function getPitchNote(frequency: number): string {
  const notes = [
    'C',
    'C#',
    'D',
    'D#',
    'E',
    'F',
    'F#',
    'G',
    'G#',
    'A',
    'A#',
    'B',
  ]

  const A4 = 440
  const semitoneOffset = 12 * Math.log2(frequency / A4)
  const semitonesFromC = semitoneOffset + 57 // A4 is 57 semitones above C0
  const octave = Math.floor(semitonesFromC / 12)
  const note = notes[Math.round(semitonesFromC % 12)]

  return `${note}${octave}`
}

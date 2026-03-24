/**
 * Audio Waveform Visualization
 * Canvas-based waveform rendering with real-time analysis
 */

'use client'

import { useEffect, useRef } from 'react'

interface AudioWaveformProps {
  data: Float32Array
  isProcessed: boolean
  currentTime: number
  onTimeChange: (time: number) => void
}

export function AudioWaveform({
  data,
  isProcessed,
  currentTime,
  onTimeChange,
}: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container || !data) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Set canvas size
    const width = container.clientWidth
    const height = container.clientHeight
    canvas.width = width
    canvas.height = height

    // Clear canvas
    ctx.fillStyle = isProcessed ? '#1a2332' : '#0f1419'
    ctx.fillRect(0, 0, width, height)

    // Draw grid lines
    ctx.strokeStyle = '#2d3748'
    ctx.lineWidth = 1
    for (let i = 0; i <= 10; i++) {
      const y = (height / 10) * i
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
      ctx.stroke()
    }

    // Draw waveform
    const samplesPerPixel = Math.ceil(data.length / width)
    const color = isProcessed ? '#10b981' : '#f59e0b'

    ctx.strokeStyle = color
    ctx.lineWidth = 1

    for (let i = 0; i < width; i++) {
      let min = 0
      let max = 0

      for (let j = 0; j < samplesPerPixel; j++) {
        const idx = i * samplesPerPixel + j
        if (idx < data.length) {
          const value = data[idx]
          min = Math.min(min, value)
          max = Math.max(max, value)
        }
      }

      const centerY = height / 2
      const minY = centerY + min * (height / 2)
      const maxY = centerY + max * (height / 2)

      ctx.beginPath()
      ctx.moveTo(i, minY)
      ctx.lineTo(i, maxY)
      ctx.stroke()
    }

    // Draw center line
    ctx.strokeStyle = '#4b5563'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(0, height / 2)
    ctx.lineTo(width, height / 2)
    ctx.stroke()

    // Draw playhead
    const playheadX = (currentTime / (data.length / 44100)) * width
    ctx.strokeStyle = '#3b82f6'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(playheadX, 0)
    ctx.lineTo(playheadX, height)
    ctx.stroke()
  }, [data, isProcessed, currentTime])

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !data) return

    const rect = canvas.getBoundingClientRect()
    const x = e.clientX - rect.left
    const progress = x / canvas.width
    const time = progress * (data.length / 44100)

    onTimeChange(Math.max(0, Math.min(time, data.length / 44100)))
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full bg-gradient-to-b from-background to-secondary/20 rounded-lg overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="w-full h-full cursor-pointer"
      />
    </div>
  )
}

/**
 * Audio Uploader Component
 * Drag-and-drop file upload with format validation
 */

'use client'

import { useCallback } from 'react'
import { Upload, Music } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AudioUploaderProps {
  onFileUpload: (file: File) => void
  isLoading: boolean
}

const SUPPORTED_FORMATS = ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/aac', 'audio/flac']

export function AudioUploader({ onFileUpload, isLoading }: AudioUploaderProps) {
  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      const file = e.dataTransfer.files[0]
      if (file && SUPPORTED_FORMATS.includes(file.type)) {
        onFileUpload(file)
      }
    },
    [onFileUpload]
  )

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onFileUpload(file)
    }
  }

  return (
    <div
      onDrop={handleDrop}
      onDragOver={e => e.preventDefault()}
      className="flex h-full items-center justify-center rounded-lg border-2 border-dashed border-border bg-secondary/20 transition hover:border-accent hover:bg-secondary/30"
    >
      <div className="text-center space-y-6">
        <div className="flex justify-center">
          <div className="w-16 h-16 rounded-lg bg-accent/20 flex items-center justify-center">
            <Music className="h-8 w-8 text-accent" />
          </div>
        </div>

        <div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Upload Audio File</h2>
          <p className="text-sm text-muted-foreground mb-4">
            Drag and drop your audio file here, or click to browse
          </p>
          <p className="text-xs text-muted-foreground">
            Supported formats: MP3, WAV, OGG, AAC, FLAC (up to 100MB)
          </p>
        </div>

        <div className="relative">
          <input
            type="file"
            accept={SUPPORTED_FORMATS.join(',')}
            onChange={handleFileInput}
            disabled={isLoading}
            className="sr-only"
            id="audio-upload"
          />
          <label htmlFor="audio-upload">
            <Button asChild disabled={isLoading}>
              <span className="cursor-pointer gap-2">
                <Upload className="h-4 w-4" />
                {isLoading ? 'Loading...' : 'Select File'}
              </span>
            </Button>
          </label>
        </div>
      </div>
    </div>
  )
}

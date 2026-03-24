/**
 * CPU-based signal processing operations
 * High-performance FFT, filters, and DSP algorithms
 */

/**
 * Cooley-Tukey FFT implementation
 * Power-of-2 FFT for O(n log n) complexity
 */
export class FFT {
  private size: number
  private cosTable: Float32Array
  private sinTable: Float32Array
  private bitReverse: Uint32Array

  constructor(size: number) {
    if ((size & (size - 1)) !== 0) {
      throw new Error('FFT size must be power of 2')
    }

    this.size = size
    this.cosTable = new Float32Array(size / 2)
    this.sinTable = new Float32Array(size / 2)
    this.bitReverse = new Uint32Array(size)

    // Precompute twiddle factors
    for (let i = 0; i < size / 2; i++) {
      const angle = (-2 * Math.PI * i) / size
      this.cosTable[i] = Math.cos(angle)
      this.sinTable[i] = Math.sin(angle)
    }

    // Precompute bit reversal indices
    for (let i = 0; i < size; i++) {
      let reversed = 0
      let n = i
      for (let j = 0; j < Math.log2(size); j++) {
        reversed = (reversed << 1) | (n & 1)
        n >>= 1
      }
      this.bitReverse[i] = reversed
    }
  }

  forward(real: Float32Array, imag: Float32Array): void {
    if (real.length !== this.size || imag.length !== this.size) {
      throw new Error('Input size mismatch')
    }

    // Bit reversal
    for (let i = 0; i < this.size; i++) {
      const j = this.bitReverse[i]
      if (i < j) {
        ;[real[i], real[j]] = [real[j], real[i]];
        [imag[i], imag[j]] = [imag[j], imag[i]]
      }
    }

    // Cooley-Tukey FFT
    for (let stage = 0; stage < Math.log2(this.size); stage++) {
      const m = 1 << (stage + 1)
      const m2 = m >> 1

      for (let k = 0; k < this.size; k += m) {
        for (let j = 0; j < m2; j++) {
          const idx = (j * this.size) / m
          const wr = this.cosTable[idx]
          const wi = this.sinTable[idx]

          const i0 = k + j
          const i1 = i0 + m2

          const tr = wr * real[i1] - wi * imag[i1]
          const ti = wr * imag[i1] + wi * real[i1]

          real[i1] = real[i0] - tr
          imag[i1] = imag[i0] - ti
          real[i0] += tr
          imag[i0] += ti
        }
      }
    }
  }

  inverse(real: Float32Array, imag: Float32Array): void {
    // Conjugate
    for (let i = 0; i < this.size; i++) {
      imag[i] = -imag[i]
    }

    this.forward(real, imag)

    // Conjugate and scale
    const scale = 1 / this.size
    for (let i = 0; i < this.size; i++) {
      real[i] *= scale
      imag[i] *= -scale
    }
  }
}

export function createFFT(size: number): FFT {
  return new FFT(size)
}

export function performFFT(
  fft: FFT,
  input: Float32Array
): { real: Float32Array; imag: Float32Array } {
  const real = new Float32Array(fft['size'])
  const imag = new Float32Array(fft['size'])

  for (let i = 0; i < Math.min(input.length, fft['size']); i++) {
    real[i] = input[i]
  }

  fft.forward(real, imag)
  return { real, imag }
}

export function performIFFT(
  fft: FFT,
  real: Float32Array,
  imag: Float32Array
): { real: Float32Array; imag: Float32Array; data: Float32Array } {
  const realCopy = new Float32Array(real)
  const imagCopy = new Float32Array(imag)

  fft.inverse(realCopy, imagCopy)
  return { real: realCopy, imag: imagCopy, data: realCopy }
}

/**
 * Compute magnitude spectrum from FFT output
 */
export function getMagnitudeSpectrum(
  real: Float32Array,
  imag: Float32Array
): Float32Array {
  const magnitude = new Float32Array(real.length)
  for (let i = 0; i < real.length; i++) {
    magnitude[i] = Math.sqrt(real[i] ** 2 + imag[i] ** 2)
  }
  return magnitude
}

/**
 * Estimate noise floor from quiet frames
 */
export function estimateNoise(frames: Float32Array[], threshold: number = 0.01): Float32Array {
  const frameSize = frames[0]?.length || 2048
  const fft = createFFT(frameSize)
  const noiseSpectrum = new Float32Array(frameSize / 2)
  let noiseFrameCount = 0

  for (const frame of frames) {
    const energy = frame.reduce((sum, s) => sum + s * s, 0) / frame.length
    const rms = Math.sqrt(energy)

    if (rms < threshold) {
      const { real, imag } = performFFT(fft, frame)
      for (let i = 0; i < frameSize / 2; i++) {
        noiseSpectrum[i] += Math.sqrt(real[i] ** 2 + imag[i] ** 2)
      }
      noiseFrameCount++
    }
  }

  if (noiseFrameCount > 0) {
    for (let i = 0; i < frameSize / 2; i++) {
      noiseSpectrum[i] /= noiseFrameCount
    }
  }

  return noiseSpectrum
}

/**
 * Apply frequency-domain smoothing
 */
export function smoothSpectrum(spectrum: Float32Array, windowSize: number = 3): Float32Array {
  const smoothed = new Float32Array(spectrum.length)
  const halfWindow = Math.floor(windowSize / 2)

  for (let i = 0; i < spectrum.length; i++) {
    let sum = 0
    let count = 0

    for (let j = -halfWindow; j <= halfWindow; j++) {
      const idx = i + j
      if (idx >= 0 && idx < spectrum.length) {
        sum += spectrum[idx]
        count++
      }
    }

    smoothed[i] = sum / count
  }

  return smoothed
}

/**
 * Compute RMS energy of audio
 */
export function computeRMS(data: Float32Array): number {
  let sum = 0
  for (let i = 0; i < data.length; i++) {
    sum += data[i] * data[i]
  }
  return Math.sqrt(sum / data.length)
}

/**
 * Convert to dB scale
 */
export function toDb(linear: number): number {
  return 20 * Math.log10(linear + 1e-10)
}

/**
 * Convert from dB scale
 */
export function fromDb(db: number): number {
  return 10 ** (db / 20)
}

/**
 * Peak detection for onset detection
 */
export function detectPeaks(data: Float32Array, threshold: number = 0.1): number[] {
  const peaks: number[] = []
  for (let i = 1; i < data.length - 1; i++) {
    if (data[i] > threshold && data[i] > data[i - 1] && data[i] > data[i + 1]) {
      peaks.push(i)
    }
  }
  return peaks
}

/**
 * Compute spectral centroid
 */
export function spectralCentroid(magnitude: Float32Array, sampleRate: number): number {
  let numerator = 0
  let denominator = 0

  for (let i = 0; i < magnitude.length; i++) {
    const freq = (i * sampleRate) / (magnitude.length * 2)
    numerator += freq * magnitude[i]
    denominator += magnitude[i]
  }

  return denominator > 0 ? numerator / denominator : 0
}

/**
 * Autocorrelation for pitch detection
 */
export function autocorrelation(data: Float32Array, maxLag: number): Float32Array {
  const result = new Float32Array(maxLag)
  const mean = data.reduce((a, b) => a + b, 0) / data.length

  let numerator = 0
  for (let i = 0; i < data.length; i++) {
    numerator += (data[i] - mean) ** 2
  }

  for (let lag = 0; lag < maxLag; lag++) {
    let sum = 0
    for (let i = 0; i < data.length - lag; i++) {
      sum += (data[i] - mean) * (data[i + lag] - mean)
    }
    result[lag] = sum / numerator
  }

  return result
}

export {}

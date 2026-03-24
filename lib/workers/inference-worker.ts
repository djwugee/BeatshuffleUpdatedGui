/**
 * Inference Worker - Runs compute-intensive operations off main thread
 * Handles both GPU and CPU workloads with message passing protocol
 */

import { createFFT, performFFT, performIFFT } from '../cpu/cpu-ops'
import type { WorkerMessage, WorkerResponse } from './worker-pool'

// Worker state
let fftCache: Map<number, ReturnType<typeof createFFT>> = new Map()

/**
 * Process messages from main thread
 */
self.onmessage = async (event: MessageEvent<WorkerMessage>) => {
  const { id, type, payload } = event.data

  try {
    let response: any

    switch (type) {
      case 'FFT': {
        const { size, data } = payload
        const fft = fftCache.get(size) || createFFT(size)
        if (!fftCache.has(size)) fftCache.set(size, fft)
        response = performFFT(fft, data)
        break
      }

      case 'IFFT': {
        const { size, real, imag } = payload
        const fft = fftCache.get(size) || createFFT(size)
        if (!fftCache.has(size)) fftCache.set(size, fft)
        response = performIFFT(fft, real, imag)
        break
      }

      case 'SPECTRAL_SUBTRACTION': {
        const { signal, noiseProfile, factor } = payload
        response = spectralSubtraction(signal, noiseProfile, factor)
        break
      }

      case 'WIENER_FILTER': {
        const { signal, noiseEstimate } = payload
        response = wienerFilter(signal, noiseEstimate)
        break
      }

      case 'GAIN_NORMALIZE': {
        const { data, targetDb } = payload
        response = gainNormalize(data, targetDb)
        break
      }

      case 'RESAMPLE': {
        const { data, inputSR, outputSR } = payload
        response = resample(data, inputSR, outputSR)
        break
      }

      case 'CONVOLVE': {
        const { signal, kernel } = payload
        response = convolve(signal, kernel)
        break
      }

      default:
        throw new Error(`Unknown worker task: ${type}`)
    }

    const workerResponse: WorkerResponse = {
      id,
      success: true,
      result: response,
    }

    self.postMessage(workerResponse)
  } catch (error) {
    const workerResponse: WorkerResponse = {
      id,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }

    self.postMessage(workerResponse)
  }
}

/**
 * Spectral subtraction for noise reduction
 * Subtracts estimated noise from signal spectrum
 */
function spectralSubtraction(
  signal: Float32Array,
  noiseProfile: Float32Array,
  factor: number = 1.0
): { cleaned: Float32Array; spectrum: Float32Array } {
  const frameSize = 2048
  const hopSize = 512
  const windows = Math.ceil((signal.length - frameSize) / hopSize) + 1
  const output = new Float32Array(signal.length)

  const fft = createFFT(frameSize)
  let outputIdx = 0

  for (let i = 0; i < windows; i++) {
    const start = i * hopSize
    const end = Math.min(start + frameSize, signal.length)
    const frame = new Float32Array(frameSize)

    // Apply Hann window
    for (let j = 0; j < frameSize; j++) {
      const idx = start + j
      if (idx < signal.length) {
        const window = Math.sin((Math.PI * j) / frameSize) ** 2
        frame[j] = (idx < signal.length ? signal[idx] : 0) * window
      }
    }

    const { real, imag } = performFFT(fft, frame)
    const magnitude = new Float32Array(frameSize / 2)

    // Subtract noise spectrum
    for (let k = 0; k < frameSize / 2; k++) {
      const mag = Math.sqrt(real[k] ** 2 + imag[k] ** 2)
      const noiseMag = noiseProfile[k % noiseProfile.length]
      const cleaned = Math.max(0, mag - factor * noiseMag)
      magnitude[k] = cleaned

      const phase = Math.atan2(imag[k], real[k])
      real[k] = cleaned * Math.cos(phase)
      imag[k] = cleaned * Math.sin(phase)
    }

    const { data: frameOut } = performIFFT(fft, real, imag)

    // Overlap-add synthesis
    for (let j = 0; j < frameSize; j++) {
      const idx = start + j
      if (idx < output.length) {
        output[idx] += frameOut[j] / 2
      }
    }
  }

  return { cleaned: output, spectrum: new Float32Array() }
}

/**
 * Wiener filtering for adaptive denoising
 */
function wienerFilter(
  signal: Float32Array,
  noiseEstimate: Float32Array
): Float32Array {
  const output = new Float32Array(signal.length)
  const frameSize = 2048
  const fft = createFFT(frameSize)

  const frames = Math.ceil(signal.length / frameSize)

  for (let i = 0; i < frames; i++) {
    const start = i * frameSize
    const frame = signal.slice(start, start + frameSize)

    const { real, imag } = performFFT(fft, frame)
    const power = new Float32Array(real.length)

    for (let k = 0; k < real.length; k++) {
      power[k] = real[k] ** 2 + imag[k] ** 2
    }

    // Wiener gain: P_signal / (P_signal + P_noise)
    for (let k = 0; k < real.length; k++) {
      const noiseVar = noiseEstimate[k % noiseEstimate.length] ** 2
      const gain = Math.max(0, (power[k] - noiseVar) / (power[k] + 1e-10))

      real[k] *= gain
      imag[k] *= gain
    }

    const { data } = performIFFT(fft, real, imag)
    output.set(data.slice(0, Math.min(frameSize, signal.length - start)), start)
  }

  return output
}

/**
 * Normalize audio to target loudness in dB
 */
function gainNormalize(data: Float32Array, targetDb: number = -20): Float32Array {
  const output = new Float32Array(data)
  let sum = 0

  for (let i = 0; i < output.length; i++) {
    sum += output[i] ** 2
  }

  const rms = Math.sqrt(sum / output.length)
  const currentDb = 20 * Math.log10(rms + 1e-10)
  const gainDb = targetDb - currentDb
  const gain = 10 ** (gainDb / 20)

  for (let i = 0; i < output.length; i++) {
    output[i] *= gain
    // Soft clipping to prevent distortion
    output[i] = Math.tanh(output[i])
  }

  return output
}

/**
 * Resample audio using linear interpolation
 */
function resample(
  data: Float32Array,
  inputSR: number,
  outputSR: number
): Float32Array {
  if (inputSR === outputSR) return data

  const ratio = outputSR / inputSR
  const outputLength = Math.floor(data.length * ratio)
  const output = new Float32Array(outputLength)

  for (let i = 0; i < outputLength; i++) {
    const srcIdx = i / ratio
    const srcIdxFloor = Math.floor(srcIdx)
    const frac = srcIdx - srcIdxFloor

    const y0 = data[srcIdxFloor] || 0
    const y1 = data[srcIdxFloor + 1] || 0

    output[i] = y0 * (1 - frac) + y1 * frac
  }

  return output
}

/**
 * Convolution using FFT for efficiency
 */
function convolve(signal: Float32Array, kernel: Float32Array): Float32Array {
  const fftSize = Math.pow(
    2,
    Math.ceil(Math.log2(signal.length + kernel.length - 1))
  )
  const fft = createFFT(fftSize)

  const signalPadded = new Float32Array(fftSize)
  signalPadded.set(signal)

  const kernelPadded = new Float32Array(fftSize)
  kernelPadded.set(kernel)

  const { real: signalReal, imag: signalImag } = performFFT(fft, signalPadded)
  const { real: kernelReal, imag: kernelImag } = performFFT(fft, kernelPadded)

  const outReal = new Float32Array(fftSize)
  const outImag = new Float32Array(fftSize)

  for (let i = 0; i < fftSize; i++) {
    outReal[i] = signalReal[i] * kernelReal[i] - signalImag[i] * kernelImag[i]
    outImag[i] = signalReal[i] * kernelImag[i] + signalImag[i] * kernelReal[i]
  }

  const { data } = performIFFT(fft, outReal, outImag)
  return data.slice(0, signal.length + kernel.length - 1)
}

export {}

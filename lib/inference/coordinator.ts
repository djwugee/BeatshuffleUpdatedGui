/**
 * Hybrid Inference Coordinator
 * Intelligently routes workloads between GPU (WebGPU) and CPU (Web Workers)
 * based on operation type, data size, and device capabilities
 */

import { WebGPUEngine } from '../webgpu/engine'
import { WorkerPool } from '../workers/worker-pool'
import { PerformanceMonitor } from './performance-monitor'

export interface CoordinatorConfig {
  maxWorkers?: number
  gpuThreshold?: number // bytes - use GPU if data > threshold
  cpuFallback?: boolean
  monitorPerformance?: boolean
}

export interface InferenceTask {
  id: string
  type:
    | 'FFT'
    | 'IFFT'
    | 'SPECTRAL_SUBTRACTION'
    | 'WIENER_FILTER'
    | 'MATRIX_MULTIPLY'
    | 'CONVOLUTION'
    | 'NORMALIZE'
    | 'RESAMPLE'
  payload: any
  priority?: number
}

export interface InferenceResult {
  id: string
  result: any
  duration: number
  executedOn: 'GPU' | 'CPU'
  metadata?: {
    dataSize: number
    kernelTime: number
    transferTime: number
  }
}

export class InferenceCoordinator {
  private gpuEngine: WebGPUEngine | null = null
  private workerPool: WorkerPool
  private performanceMonitor: PerformanceMonitor
  private config: Required<CoordinatorConfig>
  private taskQueue: InferenceTask[] = []
  private isProcessing = false

  constructor(config: CoordinatorConfig = {}) {
    this.config = {
      maxWorkers: config.maxWorkers ?? 4,
      gpuThreshold: config.gpuThreshold ?? 1024 * 1024, // 1MB
      cpuFallback: config.cpuFallback ?? true,
      monitorPerformance: config.monitorPerformance ?? true,
    }

    this.workerPool = new WorkerPool(this.config.maxWorkers)
    this.performanceMonitor = new PerformanceMonitor()
  }

  /**
   * Initialize GPU if available
   */
  async init(): Promise<void> {
    try {
      this.gpuEngine = new WebGPUEngine()
      await this.gpuEngine.initialize()
      console.log('[Coordinator] WebGPU initialized successfully')
    } catch (error) {
      console.warn('[Coordinator] WebGPU not available, using CPU fallback', error)
      if (!this.config.cpuFallback) {
        throw error
      }
    }
  }

  /**
   * Submit a task to the inference pipeline
   */
  async submit(task: InferenceTask): Promise<InferenceResult> {
    const startTime = performance.now()

    // Determine execution path
    const useGPU = await this.shouldUseGPU(task)

    let result: any
    let executedOn: 'GPU' | 'CPU'

    try {
      if (useGPU && this.gpuEngine) {
        result = await this.executeGPU(task)
        executedOn = 'GPU'
      } else {
        result = await this.executeCPU(task)
        executedOn = 'CPU'
      }
    } catch (error) {
      // Fallback to CPU if GPU fails
      if (useGPU && this.config.cpuFallback) {
        console.warn(`[Coordinator] GPU execution failed for ${task.type}, falling back to CPU`)
        result = await this.executeCPU(task)
        executedOn = 'CPU'
      } else {
        throw error
      }
    }

    const duration = performance.now() - startTime

    const inferenceResult: InferenceResult = {
      id: task.id,
      result,
      duration,
      executedOn,
    }

    if (this.config.monitorPerformance) {
      this.performanceMonitor.recordExecution(task.type, executedOn, duration)
    }

    return inferenceResult
  }

  /**
   * Execute operation on GPU
   */
  private async executeGPU(task: InferenceTask): Promise<any> {
    if (!this.gpuEngine) throw new Error('GPU not initialized')

    const { type, payload } = task

    switch (type) {
      case 'FFT':
        return this.gpuEngine.performFFT(payload.data, payload.size)

      case 'MATRIX_MULTIPLY':
        return this.gpuEngine.matrixMultiply(
          payload.a,
          payload.b,
          payload.size
        )

      case 'CONVOLUTION':
        return this.gpuEngine.convolve(payload.signal, payload.kernel)

      case 'SPECTRAL_SUBTRACTION':
        return this.gpuEngine.spectralSubtraction(
          payload.signal,
          payload.noiseProfile,
          payload.factor
        )

      default:
        throw new Error(`GPU execution not supported for ${type}`)
    }
  }

  /**
   * Execute operation on CPU (via Web Worker)
   */
  private async executeCPU(task: InferenceTask): Promise<any> {
    return this.workerPool.execute(task)
  }

  /**
   * Determine if task should run on GPU based on heuristics
   */
  private async shouldUseGPU(task: InferenceTask): Promise<boolean> {
    if (!this.gpuEngine) return false

    const { type, payload } = task

    // Operations that benefit from GPU acceleration
    const gpuFriendly = ['MATRIX_MULTIPLY', 'FFT', 'CONVOLUTION', 'SPECTRAL_SUBTRACTION']

    if (!gpuFriendly.includes(type)) {
      return false
    }

    // Estimate data size
    let dataSize = 0
    if (payload.data instanceof Float32Array) {
      dataSize = payload.data.byteLength
    } else if (payload.a && payload.b) {
      dataSize = (payload.a.byteLength || 0) + (payload.b.byteLength || 0)
    }

    // Use GPU for large datasets
    if (dataSize > this.config.gpuThreshold) {
      return true
    }

    // Check performance history
    const stats = this.performanceMonitor.getStats(type)
    if (stats && stats.gpuAvgTime > 0 && stats.cpuAvgTime > 0) {
      return stats.gpuAvgTime < stats.cpuAvgTime
    }

    return false
  }

  /**
   * Get performance statistics
   */
  getPerformanceStats() {
    return this.performanceMonitor.getAllStats()
  }

  /**
   * Batch process multiple tasks
   */
  async submitBatch(tasks: InferenceTask[]): Promise<InferenceResult[]> {
    return Promise.all(tasks.map(task => this.submit(task)))
  }

  /**
   * Cleanup resources
   */
  async dispose(): Promise<void> {
    if (this.gpuEngine) {
      await this.gpuEngine.dispose()
    }
    await this.workerPool.terminate()
  }
}

// Singleton instance
let coordinator: InferenceCoordinator | null = null

export async function getInferenceCoordinator(
  config?: CoordinatorConfig
): Promise<InferenceCoordinator> {
  if (!coordinator) {
    coordinator = new InferenceCoordinator(config)
    await coordinator.init()
  }
  return coordinator
}

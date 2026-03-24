/**
 * Performance Monitoring & Benchmarking Utility
 * Tracks GPU vs CPU performance metrics for intelligent task routing
 */

export interface ExecutionMetrics {
  type: string
  executedOn: 'GPU' | 'CPU'
  duration: number
  timestamp: number
}

export interface TaskStats {
  taskType: string
  gpuCount: number
  cpuCount: number
  gpuTotalTime: number
  cpuTotalTime: number
  gpuAvgTime: number
  cpuAvgTime: number
  gpuMin: number
  gpuMax: number
  cpuMin: number
  cpuMax: number
}

export class PerformanceMonitor {
  private metrics: ExecutionMetrics[] = []
  private readonly maxMetrics = 10000 // Keep last 10k metrics

  recordExecution(
    taskType: string,
    executedOn: 'GPU' | 'CPU',
    duration: number
  ): void {
    this.metrics.push({
      type: taskType,
      executedOn,
      duration,
      timestamp: Date.now(),
    })

    // Keep memory bounded
    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics)
    }
  }

  getStats(taskType: string): TaskStats | null {
    const relevant = this.metrics.filter(m => m.type === taskType)

    if (relevant.length === 0) {
      return null
    }

    const gpuMetrics = relevant.filter(m => m.executedOn === 'GPU')
    const cpuMetrics = relevant.filter(m => m.executedOn === 'CPU')

    const gpuTimes = gpuMetrics.map(m => m.duration)
    const cpuTimes = cpuMetrics.map(m => m.duration)

    return {
      taskType,
      gpuCount: gpuMetrics.length,
      cpuCount: cpuMetrics.length,
      gpuTotalTime: gpuTimes.reduce((a, b) => a + b, 0),
      cpuTotalTime: cpuTimes.reduce((a, b) => a + b, 0),
      gpuAvgTime: gpuTimes.length > 0 ? gpuTimes.reduce((a, b) => a + b) / gpuTimes.length : 0,
      cpuAvgTime: cpuTimes.length > 0 ? cpuTimes.reduce((a, b) => a + b) / cpuTimes.length : 0,
      gpuMin: gpuTimes.length > 0 ? Math.min(...gpuTimes) : 0,
      gpuMax: gpuTimes.length > 0 ? Math.max(...gpuTimes) : 0,
      cpuMin: cpuTimes.length > 0 ? Math.min(...cpuTimes) : 0,
      cpuMax: cpuTimes.length > 0 ? Math.max(...cpuTimes) : 0,
    }
  }

  getAllStats(): TaskStats[] {
    const taskTypes = [...new Set(this.metrics.map(m => m.type))]
    return taskTypes.map(type => this.getStats(type)).filter((s): s is TaskStats => s !== null)
  }

  /**
   * Get performance improvement ratio (GPU vs CPU)
   */
  getImprovement(taskType: string): number {
    const stats = this.getStats(taskType)
    if (!stats || stats.gpuAvgTime === 0 || stats.cpuAvgTime === 0) {
      return 0
    }
    return stats.cpuAvgTime / stats.gpuAvgTime
  }

  /**
   * Clear metrics
   */
  clear(): void {
    this.metrics = []
  }

  /**
   * Export metrics as JSON
   */
  export(): string {
    return JSON.stringify({
      timestamp: new Date().toISOString(),
      metrics: this.metrics,
      stats: this.getAllStats(),
    })
  }

  /**
   * Get detailed timeline for profiling
   */
  getTimeline(taskType?: string): ExecutionMetrics[] {
    if (taskType) {
      return this.metrics.filter(m => m.type === taskType)
    }
    return this.metrics
  }

  /**
   * Calculate percentiles
   */
  getPercentile(taskType: string, percentile: number): { gpu: number; cpu: number } {
    const stats = this.metrics.filter(m => m.type === taskType)

    const gpuTimes = stats
      .filter(m => m.executedOn === 'GPU')
      .map(m => m.duration)
      .sort((a, b) => a - b)

    const cpuTimes = stats
      .filter(m => m.executedOn === 'CPU')
      .map(m => m.duration)
      .sort((a, b) => a - b)

    const getPercentileValue = (arr: number[], p: number) => {
      if (arr.length === 0) return 0
      const index = Math.ceil((p / 100) * arr.length) - 1
      return arr[Math.max(0, index)]
    }

    return {
      gpu: getPercentileValue(gpuTimes, percentile),
      cpu: getPercentileValue(cpuTimes, percentile),
    }
  }

  /**
   * Find optimal threshold for GPU/CPU routing
   */
  findOptimalThreshold(taskType: string): number {
    const stats = this.getStats(taskType)
    if (!stats || stats.gpuCount === 0 || stats.cpuCount === 0) {
      return 1024 * 1024 // Default 1MB
    }

    // Simple heuristic: prefer execution path with better average time
    // Return a data size threshold that would make the routing decision
    return Math.max(1024, stats.gpuAvgTime / stats.cpuAvgTime) * 1024
  }
}

/**
 * Global performance monitor instance
 */
let globalMonitor: PerformanceMonitor | null = null

export function getPerformanceMonitor(): PerformanceMonitor {
  if (!globalMonitor) {
    globalMonitor = new PerformanceMonitor()
  }
  return globalMonitor
}

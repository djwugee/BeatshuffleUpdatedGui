/**
 * Web Worker Pool
 *
 * Manages a pool of Web Workers for CPU-parallel compute tasks.
 * Features: load balancing, lifecycle management, error recovery,
 * SharedArrayBuffer zero-copy when available, and graceful degradation.
 */

export interface WorkerTask {
  id: string
  type: string
  payload: ArrayBuffer | SharedArrayBuffer | Record<string, unknown>
  transferable?: Transferable[]
}

export interface WorkerResult {
  id: string
  type: string
  data: ArrayBuffer | Float32Array | Record<string, unknown>
  duration: number
  workerId: number
}

interface ManagedWorker {
  worker: Worker
  id: number
  busy: boolean
  taskCount: number
  errorCount: number
  lastActivity: number
}

type TaskResolver = {
  resolve: (result: WorkerResult) => void
  reject: (error: Error) => void
  startTime: number
  taskId: string
}

const MAX_ERROR_COUNT = 5
const WORKER_IDLE_TIMEOUT = 60000

export class WorkerPool {
  private workers: ManagedWorker[] = []
  private taskQueue: Array<{
    task: WorkerTask
    resolver: TaskResolver
  }> = []
  private pendingTasks: Map<string, TaskResolver> = new Map()
  private workerScript: string
  private maxWorkers: number
  private destroyed = false
  private sharedArrayBufferSupported: boolean

  constructor(maxWorkers?: number) {
    this.maxWorkers = maxWorkers ?? Math.max(navigator.hardwareConcurrency - 1, 2)
    this.sharedArrayBufferSupported = typeof SharedArrayBuffer !== "undefined"
    this.workerScript = this.buildWorkerScript()
  }

  private buildWorkerScript(): string {
    const code = `
'use strict';

// CPU Compute Kernels
const Kernels = {
  matmul(data) {
    const { a, b, M, N, K } = data;
    const aArr = new Float32Array(a);
    const bArr = new Float32Array(b);
    const result = new Float32Array(M * N);

    // Block tiled matmul for cache efficiency
    const BLOCK = 32;
    for (let bi = 0; bi < M; bi += BLOCK) {
      for (let bj = 0; bj < N; bj += BLOCK) {
        for (let bk = 0; bk < K; bk += BLOCK) {
          const iEnd = Math.min(bi + BLOCK, M);
          const jEnd = Math.min(bj + BLOCK, N);
          const kEnd = Math.min(bk + BLOCK, K);
          for (let i = bi; i < iEnd; i++) {
            for (let k = bk; k < kEnd; k++) {
              const aVal = aArr[i * K + k];
              for (let j = bj; j < jEnd; j++) {
                result[i * N + j] += aVal * bArr[k * N + j];
              }
            }
          }
        }
      }
    }
    return { buffer: result.buffer, length: M * N };
  },

  fft(data) {
    const { real: realBuf, imag: imagBuf, direction } = data;
    const real = new Float32Array(realBuf);
    const imag = new Float32Array(imagBuf);
    const n = real.length;

    // Bit reversal
    const logN = Math.log2(n) | 0;
    for (let i = 0; i < n; i++) {
      let rev = 0;
      for (let j = 0; j < logN; j++) {
        rev = (rev << 1) | ((i >> j) & 1);
      }
      if (rev > i) {
        [real[i], real[rev]] = [real[rev], real[i]];
        [imag[i], imag[rev]] = [imag[rev], imag[i]];
      }
    }

    // Cooley-Tukey butterfly
    for (let s = 1; s <= logN; s++) {
      const m = 1 << s;
      const halfM = m >> 1;
      const angle = direction * 2 * Math.PI / m;
      const wReal = Math.cos(angle);
      const wImag = Math.sin(angle);

      for (let k = 0; k < n; k += m) {
        let curReal = 1, curImag = 0;
        for (let j = 0; j < halfM; j++) {
          const tIdx = k + j + halfM;
          const tr = curReal * real[tIdx] - curImag * imag[tIdx];
          const ti = curReal * imag[tIdx] + curImag * real[tIdx];
          const uIdx = k + j;
          real[tIdx] = real[uIdx] - tr;
          imag[tIdx] = imag[uIdx] - ti;
          real[uIdx] = real[uIdx] + tr;
          imag[uIdx] = imag[uIdx] + ti;
          const newReal = curReal * wReal - curImag * wImag;
          curImag = curReal * wImag + curImag * wReal;
          curReal = newReal;
        }
      }
    }

    if (direction > 0) {
      for (let i = 0; i < n; i++) {
        real[i] /= n;
        imag[i] /= n;
      }
    }

    return { real: real.buffer, imag: imag.buffer, length: n };
  },

  conv1d(data) {
    const { input: inputBuf, kernel: kernelBuf } = data;
    const input = new Float32Array(inputBuf);
    const kernel = new Float32Array(kernelBuf);
    const n = input.length;
    const kLen = kernel.length;
    const halfK = kLen >> 1;
    const output = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < kLen; k++) {
        const idx = i - halfK + k;
        if (idx >= 0 && idx < n) {
          sum += input[idx] * kernel[k];
        }
      }
      output[i] = sum;
    }
    return { buffer: output.buffer, length: n };
  },

  activation(data) {
    const { input: inputBuf, type } = data;
    const input = new Float32Array(inputBuf);
    const output = new Float32Array(input.length);

    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      switch (type) {
        case 0: output[i] = Math.max(x, 0); break;
        case 1: output[i] = 1 / (1 + Math.exp(-x)); break;
        case 2: output[i] = Math.tanh(x); break;
        case 3: {
          const cdf = 0.5 * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
          output[i] = x * cdf;
          break;
        }
        default: output[i] = x;
      }
    }
    return { buffer: output.buffer, length: input.length };
  },

  spectralDenoise(data) {
    const { real: rBuf, imag: iBuf, noiseProfile: nBuf, threshold, reduction } = data;
    const real = new Float32Array(rBuf);
    const imag = new Float32Array(iBuf);
    const noise = new Float32Array(nBuf);
    const n = real.length;

    for (let i = 0; i < n; i++) {
      const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
      const threshVal = noise[i] * threshold;
      let gain = 1;

      if (mag < threshVal) {
        gain = reduction;
      } else if (mag < threshVal * 2) {
        const t = (mag - threshVal) / threshVal;
        gain = reduction + t * (1 - reduction);
      }
      gain = Math.max(gain, reduction);
      real[i] *= gain;
      imag[i] *= gain;
    }
    return { real: real.buffer, imag: imag.buffer, length: n };
  },

  reduce(data) {
    const { input: inputBuf, op } = data;
    const input = new Float32Array(inputBuf);
    let result;
    switch (op) {
      case 0: result = input.reduce((a, b) => a + b, 0); break;
      case 1: result = input.reduce((a, b) => Math.max(a, b), -Infinity); break;
      case 2: result = input.reduce((a, b) => Math.min(a, b), Infinity); break;
      default: result = 0;
    }
    return { value: result };
  },

  // Chunk processing for parallel workload distribution
  processChunk(data) {
    const { input: inputBuf, operation, startIdx, endIdx, params } = data;
    const input = new Float32Array(inputBuf);
    const len = endIdx - startIdx;
    const output = new Float32Array(len);

    for (let i = 0; i < len; i++) {
      const globalIdx = startIdx + i;
      const x = input[globalIdx];
      switch (operation) {
        case 'relu': output[i] = Math.max(x, 0); break;
        case 'sigmoid': output[i] = 1 / (1 + Math.exp(-x)); break;
        case 'tanh': output[i] = Math.tanh(x); break;
        case 'gelu': {
          const cdf = 0.5 * (1 + Math.tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
          output[i] = x * cdf;
          break;
        }
        case 'scale': output[i] = x * (params?.scale ?? 1); break;
        case 'abs': output[i] = Math.abs(x); break;
        default: output[i] = x;
      }
    }
    return { buffer: output.buffer, startIdx, endIdx, length: len };
  },
};

self.onmessage = function(e) {
  const { id, type, payload } = e.data;
  const start = performance.now();

  try {
    const kernel = Kernels[type];
    if (!kernel) {
      throw new Error('Unknown kernel: ' + type);
    }
    const result = kernel(payload);
    const duration = performance.now() - start;

    const transferable = [];
    if (result.buffer instanceof ArrayBuffer) transferable.push(result.buffer);
    if (result.real instanceof ArrayBuffer) transferable.push(result.real);
    if (result.imag instanceof ArrayBuffer) transferable.push(result.imag);

    self.postMessage({ id, type, data: result, duration }, transferable);
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      data: { message: err.message, stack: err.stack },
      duration: performance.now() - start,
    });
  }
};
`
    const blob = new Blob([code], { type: "application/javascript" })
    return URL.createObjectURL(blob)
  }

  private createWorker(): ManagedWorker {
    const id = this.workers.length
    const worker = new Worker(this.workerScript)
    const managed: ManagedWorker = {
      worker,
      id,
      busy: false,
      taskCount: 0,
      errorCount: 0,
      lastActivity: Date.now(),
    }

    worker.onmessage = (event: MessageEvent) => {
      const { id: taskId, type, data, duration } = event.data
      managed.busy = false
      managed.lastActivity = Date.now()

      const resolver = this.pendingTasks.get(taskId)
      if (!resolver) return

      this.pendingTasks.delete(taskId)

      if (type === "error") {
        managed.errorCount++
        if (managed.errorCount >= MAX_ERROR_COUNT) {
          this.replaceWorker(managed)
        }
        resolver.reject(new Error(data.message))
      } else {
        managed.taskCount++
        resolver.resolve({
          id: taskId,
          type,
          data,
          duration,
          workerId: managed.id,
        })
      }

      this.processQueue()
    }

    worker.onerror = (event: ErrorEvent) => {
      managed.busy = false
      managed.errorCount++

      for (const [taskId, resolver] of this.pendingTasks) {
        resolver.reject(new Error(`Worker ${id} error: ${event.message}`))
        this.pendingTasks.delete(taskId)
      }

      if (managed.errorCount >= MAX_ERROR_COUNT) {
        this.replaceWorker(managed)
      }

      this.processQueue()
    }

    this.workers.push(managed)
    return managed
  }

  private replaceWorker(managed: ManagedWorker): void {
    managed.worker.terminate()
    const idx = this.workers.indexOf(managed)
    if (idx >= 0) {
      const newWorker = new Worker(this.workerScript)
      const replacement: ManagedWorker = {
        worker: newWorker,
        id: managed.id,
        busy: false,
        taskCount: 0,
        errorCount: 0,
        lastActivity: Date.now(),
      }

      newWorker.onmessage = managed.worker.onmessage
      newWorker.onerror = managed.worker.onerror
      this.workers[idx] = replacement
    }
  }

  private getAvailableWorker(): ManagedWorker | null {
    let best: ManagedWorker | null = null
    for (const w of this.workers) {
      if (!w.busy) {
        if (!best || w.taskCount < best.taskCount) {
          best = w
        }
      }
    }

    if (!best && this.workers.length < this.maxWorkers) {
      best = this.createWorker()
    }

    return best
  }

  private processQueue(): void {
    if (this.destroyed) return

    while (this.taskQueue.length > 0) {
      const worker = this.getAvailableWorker()
      if (!worker) break

      const item = this.taskQueue.shift()!
      worker.busy = true

      const message: Record<string, unknown> = {
        id: item.task.id,
        type: item.task.type,
        payload: item.task.payload,
      }

      this.pendingTasks.set(item.task.id, item.resolver)

      try {
        worker.worker.postMessage(
          message,
          item.task.transferable ?? []
        )
      } catch (err) {
        worker.busy = false
        this.pendingTasks.delete(item.task.id)
        item.resolver.reject(
          err instanceof Error ? err : new Error(String(err))
        )
      }
    }
  }

  submit(task: WorkerTask): Promise<WorkerResult> {
    if (this.destroyed) {
      return Promise.reject(new Error("Worker pool destroyed"))
    }

    return new Promise((resolve, reject) => {
      const resolver: TaskResolver = {
        resolve,
        reject,
        startTime: performance.now(),
        taskId: task.id,
      }

      this.taskQueue.push({ task, resolver })
      this.processQueue()
    })
  }

  async submitBatch(tasks: WorkerTask[]): Promise<WorkerResult[]> {
    return Promise.all(tasks.map((task) => this.submit(task)))
  }

  getStats(): {
    totalWorkers: number
    busyWorkers: number
    queuedTasks: number
    pendingTasks: number
    totalTasksCompleted: number
    supportsSharedArrayBuffer: boolean
  } {
    return {
      totalWorkers: this.workers.length,
      busyWorkers: this.workers.filter((w) => w.busy).length,
      queuedTasks: this.taskQueue.length,
      pendingTasks: this.pendingTasks.size,
      totalTasksCompleted: this.workers.reduce(
        (sum, w) => sum + w.taskCount,
        0
      ),
      supportsSharedArrayBuffer: this.sharedArrayBufferSupported,
    }
  }

  destroy(): void {
    this.destroyed = true

    for (const [, resolver] of this.pendingTasks) {
      resolver.reject(new Error("Worker pool destroyed"))
    }
    this.pendingTasks.clear()

    for (const item of this.taskQueue) {
      item.resolver.reject(new Error("Worker pool destroyed"))
    }
    this.taskQueue.length = 0

    for (const managed of this.workers) {
      managed.worker.terminate()
    }
    this.workers.length = 0

    URL.revokeObjectURL(this.workerScript)
  }
}

let poolInstance: WorkerPool | null = null

export function getWorkerPool(): WorkerPool {
  if (!poolInstance) {
    poolInstance = new WorkerPool()
  }
  return poolInstance
}

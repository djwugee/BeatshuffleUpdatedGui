/**
 * WebGPU Inference Engine
 *
 * Provides GPU-accelerated compute via WebGPU with WGSL shaders.
 * Handles device initialization, buffer management, shader compilation,
 * and dispatching compute workloads. Falls back gracefully when WebGPU
 * is unavailable.
 */

export interface GPUBufferDescriptor {
  label: string
  size: number
  usage: GPUBufferUsageFlags
  mappedAtCreation?: boolean
}

export interface ComputePipelineConfig {
  label: string
  shaderCode: string
  entryPoint: string
  bindGroupLayoutEntries: GPUBindGroupLayoutEntry[]
}

export interface DispatchConfig {
  pipeline: GPUComputePipeline
  bindGroup: GPUBindGroup
  workgroupCountX: number
  workgroupCountY?: number
  workgroupCountZ?: number
}

export interface EngineCapabilities {
  available: boolean
  adapterName: string
  maxBufferSize: number
  maxComputeWorkgroupSizeX: number
  maxComputeWorkgroupSizeY: number
  maxComputeWorkgroupSizeZ: number
  maxComputeInvocationsPerWorkgroup: number
  maxComputeWorkgroupsPerDimension: number
  maxStorageBufferBindingSize: number
  maxBindGroups: number
}

const MAX_BUFFER_POOL_SIZE = 64
const BUFFER_ALIGNMENT = 256

export class WebGPUEngine {
  private device: GPUDevice | null = null
  private adapter: GPUAdapter | null = null
  private capabilities: EngineCapabilities | null = null
  private pipelineCache: Map<string, GPUComputePipeline> = new Map()
  private bufferPool: Map<string, GPUBuffer[]> = new Map()
  private activeBuffers: Set<GPUBuffer> = new Set()
  private initialized = false
  private initPromise: Promise<boolean> | null = null

  async initialize(): Promise<boolean> {
    if (this.initialized) return true
    if (this.initPromise) return this.initPromise

    this.initPromise = this._doInit()
    return this.initPromise
  }

  private async _doInit(): Promise<boolean> {
    if (typeof navigator === "undefined" || !("gpu" in navigator)) {
      this.capabilities = this.getUnavailableCapabilities()
      return false
    }

    try {
      this.adapter = await navigator.gpu.requestAdapter({
        powerPreference: "high-performance",
      })

      if (!this.adapter) {
        this.capabilities = this.getUnavailableCapabilities()
        return false
      }

      const requiredLimits: Record<string, number> = {}
      const adapterLimits = this.adapter.limits

      requiredLimits.maxStorageBufferBindingSize = Math.min(
        adapterLimits.maxStorageBufferBindingSize,
        256 * 1024 * 1024
      )
      requiredLimits.maxBufferSize = Math.min(
        adapterLimits.maxBufferSize,
        256 * 1024 * 1024
      )
      requiredLimits.maxComputeWorkgroupSizeX =
        adapterLimits.maxComputeWorkgroupSizeX
      requiredLimits.maxComputeWorkgroupSizeY =
        adapterLimits.maxComputeWorkgroupSizeY
      requiredLimits.maxComputeWorkgroupSizeZ =
        adapterLimits.maxComputeWorkgroupSizeZ
      requiredLimits.maxComputeInvocationsPerWorkgroup =
        adapterLimits.maxComputeInvocationsPerWorkgroup
      requiredLimits.maxComputeWorkgroupsPerDimension =
        adapterLimits.maxComputeWorkgroupsPerDimension

      this.device = await this.adapter.requestDevice({
        requiredLimits,
      })

      this.device.lost.then((info) => {
        console.error(`WebGPU device lost: ${info.message}`)
        this.initialized = false
        this.initPromise = null
        this.pipelineCache.clear()
        this.cleanupBufferPool()
      })

      this.device.onuncapturederror = (event) => {
        console.error("WebGPU uncaptured error:", event.error)
      }

      this.capabilities = {
        available: true,
        adapterName: (this.adapter as GPUAdapter).info?.device || "Unknown GPU",
        maxBufferSize: this.device.limits.maxBufferSize,
        maxComputeWorkgroupSizeX:
          this.device.limits.maxComputeWorkgroupSizeX,
        maxComputeWorkgroupSizeY:
          this.device.limits.maxComputeWorkgroupSizeY,
        maxComputeWorkgroupSizeZ:
          this.device.limits.maxComputeWorkgroupSizeZ,
        maxComputeInvocationsPerWorkgroup:
          this.device.limits.maxComputeInvocationsPerWorkgroup,
        maxComputeWorkgroupsPerDimension:
          this.device.limits.maxComputeWorkgroupsPerDimension,
        maxStorageBufferBindingSize:
          this.device.limits.maxStorageBufferBindingSize,
        maxBindGroups: this.device.limits.maxBindGroups,
      }

      this.initialized = true
      return true
    } catch (err) {
      console.error("WebGPU initialization failed:", err)
      this.capabilities = this.getUnavailableCapabilities()
      return false
    }
  }

  private getUnavailableCapabilities(): EngineCapabilities {
    return {
      available: false,
      adapterName: "N/A",
      maxBufferSize: 0,
      maxComputeWorkgroupSizeX: 0,
      maxComputeWorkgroupSizeY: 0,
      maxComputeWorkgroupSizeZ: 0,
      maxComputeInvocationsPerWorkgroup: 0,
      maxComputeWorkgroupsPerDimension: 0,
      maxStorageBufferBindingSize: 0,
      maxBindGroups: 0,
    }
  }

  getCapabilities(): EngineCapabilities | null {
    return this.capabilities
  }

  isAvailable(): boolean {
    return this.initialized && this.device !== null
  }

  getDevice(): GPUDevice {
    if (!this.device) throw new Error("WebGPU device not initialized")
    return this.device
  }

  createBuffer(desc: GPUBufferDescriptor): GPUBuffer {
    if (!this.device) throw new Error("WebGPU device not initialized")
    const alignedSize =
      Math.ceil(desc.size / BUFFER_ALIGNMENT) * BUFFER_ALIGNMENT
    const buffer = this.device.createBuffer({
      label: desc.label,
      size: alignedSize,
      usage: desc.usage,
      mappedAtCreation: desc.mappedAtCreation ?? false,
    })
    this.activeBuffers.add(buffer)
    return buffer
  }

  acquireBuffer(
    label: string,
    size: number,
    usage: GPUBufferUsageFlags
  ): GPUBuffer {
    const alignedSize =
      Math.ceil(size / BUFFER_ALIGNMENT) * BUFFER_ALIGNMENT
    const poolKey = `${alignedSize}_${usage}`
    const pool = this.bufferPool.get(poolKey)

    if (pool && pool.length > 0) {
      const buffer = pool.pop()!
      this.activeBuffers.add(buffer)
      return buffer
    }

    return this.createBuffer({ label, size: alignedSize, usage })
  }

  releaseBuffer(buffer: GPUBuffer): void {
    if (!this.activeBuffers.has(buffer)) return
    this.activeBuffers.delete(buffer)
    const poolKey = `${buffer.size}_${buffer.usage}`
    let pool = this.bufferPool.get(poolKey)
    if (!pool) {
      pool = []
      this.bufferPool.set(poolKey, pool)
    }
    if (pool.length < MAX_BUFFER_POOL_SIZE) {
      pool.push(buffer)
    } else {
      buffer.destroy()
    }
  }

  writeBuffer(buffer: GPUBuffer, data: ArrayBufferView, offset = 0): void {
    if (!this.device) throw new Error("WebGPU device not initialized")
    this.device.queue.writeBuffer(buffer, offset, data)
  }

  async readBuffer(buffer: GPUBuffer, size?: number): Promise<Float32Array> {
    if (!this.device) throw new Error("WebGPU device not initialized")

    const readSize = size ?? buffer.size
    const stagingBuffer = this.device.createBuffer({
      label: "staging-read",
      size: readSize,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    })

    const commandEncoder = this.device.createCommandEncoder()
    commandEncoder.copyBufferToBuffer(buffer, 0, stagingBuffer, 0, readSize)
    this.device.queue.submit([commandEncoder.finish()])

    await stagingBuffer.mapAsync(GPUMapMode.READ)
    const data = new Float32Array(stagingBuffer.getMappedRange().slice(0))
    stagingBuffer.unmap()
    stagingBuffer.destroy()

    return data
  }

  async createComputePipeline(
    config: ComputePipelineConfig
  ): Promise<GPUComputePipeline> {
    if (!this.device) throw new Error("WebGPU device not initialized")

    const cacheKey = `${config.label}_${config.entryPoint}`
    const cached = this.pipelineCache.get(cacheKey)
    if (cached) return cached

    const shaderModule = this.device.createShaderModule({
      label: `${config.label}-shader`,
      code: config.shaderCode,
    })

    const compilationInfo = await shaderModule.getCompilationInfo()
    for (const msg of compilationInfo.messages) {
      if (msg.type === "error") {
        throw new Error(
          `Shader compile error in ${config.label}: ${msg.message} at line ${msg.lineNum}`
        )
      }
    }

    const bindGroupLayout = this.device.createBindGroupLayout({
      label: `${config.label}-layout`,
      entries: config.bindGroupLayoutEntries,
    })

    const pipelineLayout = this.device.createPipelineLayout({
      label: `${config.label}-pipeline-layout`,
      bindGroupLayouts: [bindGroupLayout],
    })

    const pipeline = this.device.createComputePipeline({
      label: config.label,
      layout: pipelineLayout,
      compute: {
        module: shaderModule,
        entryPoint: config.entryPoint,
      },
    })

    this.pipelineCache.set(cacheKey, pipeline)
    return pipeline
  }

  createBindGroup(
    pipeline: GPUComputePipeline,
    entries: GPUBindGroupEntry[],
    label?: string
  ): GPUBindGroup {
    if (!this.device) throw new Error("WebGPU device not initialized")
    return this.device.createBindGroup({
      label: label ?? "compute-bind-group",
      layout: pipeline.getBindGroupLayout(0),
      entries,
    })
  }

  dispatch(configs: DispatchConfig[]): void {
    if (!this.device) throw new Error("WebGPU device not initialized")

    const commandEncoder = this.device.createCommandEncoder({
      label: "compute-dispatch",
    })

    for (const config of configs) {
      const pass = commandEncoder.beginComputePass({
        label: `pass-${configs.indexOf(config)}`,
      })
      pass.setPipeline(config.pipeline)
      pass.setBindGroup(0, config.bindGroup)
      pass.dispatchWorkgroups(
        config.workgroupCountX,
        config.workgroupCountY ?? 1,
        config.workgroupCountZ ?? 1
      )
      pass.end()
    }

    this.device.queue.submit([commandEncoder.finish()])
  }

  async dispatchAndRead(
    configs: DispatchConfig[],
    outputBuffer: GPUBuffer,
    outputSize?: number
  ): Promise<Float32Array> {
    this.dispatch(configs)
    await this.device!.queue.onSubmittedWorkDone()
    return this.readBuffer(outputBuffer, outputSize)
  }

  private cleanupBufferPool(): void {
    for (const pool of this.bufferPool.values()) {
      for (const buffer of pool) {
        buffer.destroy()
      }
    }
    this.bufferPool.clear()
  }

  destroy(): void {
    for (const buffer of this.activeBuffers) {
      buffer.destroy()
    }
    this.activeBuffers.clear()
    this.cleanupBufferPool()
    this.pipelineCache.clear()
    this.device?.destroy()
    this.device = null
    this.adapter = null
    this.initialized = false
    this.initPromise = null
  }
}

let engineInstance: WebGPUEngine | null = null

export function getWebGPUEngine(): WebGPUEngine {
  if (!engineInstance) {
    engineInstance = new WebGPUEngine()
  }
  return engineInstance
}

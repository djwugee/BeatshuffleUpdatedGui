/**
 * GPU Compute Operations
 *
 * High-level operations that compose the WebGPU engine and WGSL shaders
 * into usable compute functions: matmul, FFT, convolution, activations,
 * spectral denoising, reductions, and softmax.
 */

import { type WebGPUEngine } from "./engine"
import {
  matMulShader,
  fftShader,
  bitReversalShader,
  convolution1DShader,
  activationShader,
  spectralNoiseGateShader,
  reductionShader,
  softmaxShader,
  WORKGROUP_SIZE,
  TILE_SIZE,
} from "./shaders"

function storageReadLayout(binding: number): GPUBindGroupLayoutEntry {
  return {
    binding,
    visibility: GPUShaderStage.COMPUTE,
    buffer: { type: "read-only-storage" as GPUBufferBindingType },
  }
}

function storageRWLayout(binding: number): GPUBindGroupLayoutEntry {
  return {
    binding,
    visibility: GPUShaderStage.COMPUTE,
    buffer: { type: "storage" as GPUBufferBindingType },
  }
}

function uniformLayout(binding: number): GPUBindGroupLayoutEntry {
  return {
    binding,
    visibility: GPUShaderStage.COMPUTE,
    buffer: { type: "uniform" as GPUBufferBindingType },
  }
}

export async function gpuMatMul(
  engine: WebGPUEngine,
  a: Float32Array,
  b: Float32Array,
  M: number,
  N: number,
  K: number
): Promise<Float32Array> {
  const pipeline = await engine.createComputePipeline({
    label: "matmul",
    shaderCode: matMulShader,
    entryPoint: "matmul",
    bindGroupLayoutEntries: [
      storageReadLayout(0),
      storageReadLayout(1),
      storageRWLayout(2),
      uniformLayout(3),
    ],
  })

  const usage_sr = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC
  const usage_s = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST

  const bufferA = engine.acquireBuffer("matmul-A", a.byteLength, usage_s)
  const bufferB = engine.acquireBuffer("matmul-B", b.byteLength, usage_s)
  const bufferResult = engine.acquireBuffer(
    "matmul-result",
    M * N * 4,
    usage_sr | GPUBufferUsage.COPY_DST
  )

  const dims = new Uint32Array([M, N, K, 0])
  const uniformBuffer = engine.acquireBuffer(
    "matmul-dims",
    16,
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  )

  engine.writeBuffer(bufferA, a)
  engine.writeBuffer(bufferB, b)
  engine.writeBuffer(uniformBuffer, dims)

  const bindGroup = engine.createBindGroup(pipeline, [
    { binding: 0, resource: { buffer: bufferA } },
    { binding: 1, resource: { buffer: bufferB } },
    { binding: 2, resource: { buffer: bufferResult } },
    { binding: 3, resource: { buffer: uniformBuffer } },
  ])

  const result = await engine.dispatchAndRead(
    [
      {
        pipeline,
        bindGroup,
        workgroupCountX: Math.ceil(N / TILE_SIZE),
        workgroupCountY: Math.ceil(M / TILE_SIZE),
      },
    ],
    bufferResult,
    M * N * 4
  )

  engine.releaseBuffer(bufferA)
  engine.releaseBuffer(bufferB)
  engine.releaseBuffer(bufferResult)
  engine.releaseBuffer(uniformBuffer)

  return result.slice(0, M * N)
}

function nextPow2(n: number): number {
  let v = n
  v--
  v |= v >> 1
  v |= v >> 2
  v |= v >> 4
  v |= v >> 8
  v |= v >> 16
  return v + 1
}

function log2Int(n: number): number {
  let r = 0
  let v = n
  while (v > 1) {
    v >>= 1
    r++
  }
  return r
}

export async function gpuFFT(
  engine: WebGPUEngine,
  realInput: Float32Array,
  imagInput: Float32Array,
  direction: number = -1
): Promise<{ real: Float32Array; imag: Float32Array }> {
  const n = nextPow2(realInput.length)
  const logN = log2Int(n)

  const paddedReal = new Float32Array(n)
  const paddedImag = new Float32Array(n)
  paddedReal.set(realInput)
  paddedImag.set(imagInput)

  const bitRevPipeline = await engine.createComputePipeline({
    label: "bit-reversal",
    shaderCode: bitReversalShader,
    entryPoint: "bit_reversal",
    bindGroupLayoutEntries: [
      storageReadLayout(0),
      storageReadLayout(1),
      storageRWLayout(2),
      storageRWLayout(3),
      uniformLayout(4),
    ],
  })

  const fftPipeline = await engine.createComputePipeline({
    label: "fft-stage",
    shaderCode: fftShader,
    entryPoint: "fft_stage",
    bindGroupLayoutEntries: [
      storageRWLayout(0),
      storageRWLayout(1),
      uniformLayout(2),
    ],
  })

  const bufUsage =
    GPUBufferUsage.STORAGE |
    GPUBufferUsage.COPY_DST |
    GPUBufferUsage.COPY_SRC

  const inputRealBuf = engine.acquireBuffer(
    "fft-in-real",
    n * 4,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  )
  const inputImagBuf = engine.acquireBuffer(
    "fft-in-imag",
    n * 4,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  )
  const realBuf = engine.acquireBuffer("fft-real", n * 4, bufUsage)
  const imagBuf = engine.acquireBuffer("fft-imag", n * 4, bufUsage)

  engine.writeBuffer(inputRealBuf, paddedReal)
  engine.writeBuffer(inputImagBuf, paddedImag)

  const bitRevParams = new Uint32Array([n, logN, 0, 0])
  const bitRevUniform = engine.acquireBuffer(
    "bitrev-params",
    16,
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  )
  engine.writeBuffer(bitRevUniform, bitRevParams)

  const bitRevBindGroup = engine.createBindGroup(bitRevPipeline, [
    { binding: 0, resource: { buffer: inputRealBuf } },
    { binding: 1, resource: { buffer: inputImagBuf } },
    { binding: 2, resource: { buffer: realBuf } },
    { binding: 3, resource: { buffer: imagBuf } },
    { binding: 4, resource: { buffer: bitRevUniform } },
  ])

  engine.dispatch([
    {
      pipeline: bitRevPipeline,
      bindGroup: bitRevBindGroup,
      workgroupCountX: Math.ceil(n / WORKGROUP_SIZE),
    },
  ])

  for (let stage = 0; stage < logN; stage++) {
    const fftParams = new Float32Array(4)
    const fftParamsView = new DataView(fftParams.buffer)
    fftParamsView.setUint32(0, n, true)
    fftParamsView.setUint32(4, stage, true)
    fftParamsView.setFloat32(8, direction, true)
    fftParamsView.setUint32(12, 0, true)

    const fftUniform = engine.acquireBuffer(
      `fft-params-${stage}`,
      16,
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    )
    engine.writeBuffer(fftUniform, new Uint8Array(fftParams.buffer))

    const fftBindGroup = engine.createBindGroup(fftPipeline, [
      { binding: 0, resource: { buffer: realBuf } },
      { binding: 1, resource: { buffer: imagBuf } },
      { binding: 2, resource: { buffer: fftUniform } },
    ])

    engine.dispatch([
      {
        pipeline: fftPipeline,
        bindGroup: fftBindGroup,
        workgroupCountX: Math.ceil(n / 2 / WORKGROUP_SIZE),
      },
    ])

    engine.releaseBuffer(fftUniform)
  }

  const device = engine.getDevice()
  await device.queue.onSubmittedWorkDone()

  const resultReal = await engine.readBuffer(realBuf, n * 4)
  const resultImag = await engine.readBuffer(imagBuf, n * 4)

  engine.releaseBuffer(inputRealBuf)
  engine.releaseBuffer(inputImagBuf)
  engine.releaseBuffer(realBuf)
  engine.releaseBuffer(imagBuf)
  engine.releaseBuffer(bitRevUniform)

  if (direction > 0) {
    for (let i = 0; i < n; i++) {
      resultReal[i] /= n
      resultImag[i] /= n
    }
  }

  return { real: resultReal, imag: resultImag }
}

export async function gpuConv1D(
  engine: WebGPUEngine,
  input: Float32Array,
  kernel: Float32Array
): Promise<Float32Array> {
  const outputLen = input.length

  const pipeline = await engine.createComputePipeline({
    label: "conv1d",
    shaderCode: convolution1DShader,
    entryPoint: "conv1d",
    bindGroupLayoutEntries: [
      storageReadLayout(0),
      storageReadLayout(1),
      storageRWLayout(2),
      uniformLayout(3),
    ],
  })

  const inputBuf = engine.acquireBuffer(
    "conv-input",
    input.byteLength,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  )
  const kernelBuf = engine.acquireBuffer(
    "conv-kernel",
    kernel.byteLength,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  )
  const outputBuf = engine.acquireBuffer(
    "conv-output",
    outputLen * 4,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
  )

  const params = new Uint32Array([input.length, kernel.length, outputLen, 0])
  const paramsBuf = engine.acquireBuffer(
    "conv-params",
    16,
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  )

  engine.writeBuffer(inputBuf, input)
  engine.writeBuffer(kernelBuf, kernel)
  engine.writeBuffer(paramsBuf, params)

  const bindGroup = engine.createBindGroup(pipeline, [
    { binding: 0, resource: { buffer: inputBuf } },
    { binding: 1, resource: { buffer: kernelBuf } },
    { binding: 2, resource: { buffer: outputBuf } },
    { binding: 3, resource: { buffer: paramsBuf } },
  ])

  const result = await engine.dispatchAndRead(
    [
      {
        pipeline,
        bindGroup,
        workgroupCountX: Math.ceil(outputLen / WORKGROUP_SIZE),
      },
    ],
    outputBuf,
    outputLen * 4
  )

  engine.releaseBuffer(inputBuf)
  engine.releaseBuffer(kernelBuf)
  engine.releaseBuffer(outputBuf)
  engine.releaseBuffer(paramsBuf)

  return result.slice(0, outputLen)
}

export async function gpuActivation(
  engine: WebGPUEngine,
  data: Float32Array,
  type: "relu" | "sigmoid" | "tanh" | "gelu"
): Promise<Float32Array> {
  const typeMap = { relu: 0, sigmoid: 1, tanh: 2, gelu: 3 }

  const pipeline = await engine.createComputePipeline({
    label: "activation",
    shaderCode: activationShader,
    entryPoint: "activate",
    bindGroupLayoutEntries: [storageRWLayout(0), uniformLayout(1)],
  })

  const dataBuf = engine.acquireBuffer(
    "activation-data",
    data.byteLength,
    GPUBufferUsage.STORAGE |
      GPUBufferUsage.COPY_DST |
      GPUBufferUsage.COPY_SRC
  )
  const params = new Uint32Array([data.length, typeMap[type], 0, 0])
  const paramsBuf = engine.acquireBuffer(
    "activation-params",
    16,
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  )

  engine.writeBuffer(dataBuf, data)
  engine.writeBuffer(paramsBuf, params)

  const bindGroup = engine.createBindGroup(pipeline, [
    { binding: 0, resource: { buffer: dataBuf } },
    { binding: 1, resource: { buffer: paramsBuf } },
  ])

  const result = await engine.dispatchAndRead(
    [
      {
        pipeline,
        bindGroup,
        workgroupCountX: Math.ceil(data.length / WORKGROUP_SIZE),
      },
    ],
    dataBuf,
    data.byteLength
  )

  engine.releaseBuffer(dataBuf)
  engine.releaseBuffer(paramsBuf)

  return result.slice(0, data.length)
}

export async function gpuSpectralDenoise(
  engine: WebGPUEngine,
  real: Float32Array,
  imag: Float32Array,
  noiseProfile: Float32Array,
  threshold: number = 2.0,
  reduction: number = 0.05
): Promise<{ real: Float32Array; imag: Float32Array }> {
  const n = real.length

  const pipeline = await engine.createComputePipeline({
    label: "spectral-noise-gate",
    shaderCode: spectralNoiseGateShader,
    entryPoint: "noise_gate",
    bindGroupLayoutEntries: [
      storageRWLayout(0),
      storageRWLayout(1),
      storageReadLayout(2),
      uniformLayout(3),
    ],
  })

  const bufUsage =
    GPUBufferUsage.STORAGE |
    GPUBufferUsage.COPY_DST |
    GPUBufferUsage.COPY_SRC

  const realBuf = engine.acquireBuffer("denoise-real", n * 4, bufUsage)
  const imagBuf = engine.acquireBuffer("denoise-imag", n * 4, bufUsage)
  const noiseBuf = engine.acquireBuffer(
    "denoise-noise",
    noiseProfile.byteLength,
    GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  )

  const paramsData = new Float32Array(4)
  const paramsView = new DataView(paramsData.buffer)
  paramsView.setUint32(0, n, true)
  paramsView.setFloat32(4, threshold, true)
  paramsView.setFloat32(8, reduction, true)
  paramsView.setFloat32(12, 0.1, true)

  const paramsBuf = engine.acquireBuffer(
    "denoise-params",
    16,
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  )

  engine.writeBuffer(realBuf, real)
  engine.writeBuffer(imagBuf, imag)
  engine.writeBuffer(noiseBuf, noiseProfile)
  engine.writeBuffer(paramsBuf, new Uint8Array(paramsData.buffer))

  const bindGroup = engine.createBindGroup(pipeline, [
    { binding: 0, resource: { buffer: realBuf } },
    { binding: 1, resource: { buffer: imagBuf } },
    { binding: 2, resource: { buffer: noiseBuf } },
    { binding: 3, resource: { buffer: paramsBuf } },
  ])

  engine.dispatch([
    {
      pipeline,
      bindGroup,
      workgroupCountX: Math.ceil(n / WORKGROUP_SIZE),
    },
  ])

  const device = engine.getDevice()
  await device.queue.onSubmittedWorkDone()

  const resultReal = await engine.readBuffer(realBuf, n * 4)
  const resultImag = await engine.readBuffer(imagBuf, n * 4)

  engine.releaseBuffer(realBuf)
  engine.releaseBuffer(imagBuf)
  engine.releaseBuffer(noiseBuf)
  engine.releaseBuffer(paramsBuf)

  return { real: resultReal.slice(0, n), imag: resultImag.slice(0, n) }
}

export async function gpuReduce(
  engine: WebGPUEngine,
  data: Float32Array,
  op: "sum" | "max" | "min"
): Promise<number> {
  const opMap = { sum: 0, max: 1, min: 2 }

  const pipeline = await engine.createComputePipeline({
    label: "reduce",
    shaderCode: reductionShader,
    entryPoint: "reduce",
    bindGroupLayoutEntries: [
      storageReadLayout(0),
      storageRWLayout(1),
      uniformLayout(2),
    ],
  })

  let currentData = data
  while (currentData.length > 1) {
    const n = currentData.length
    const numWorkgroups = Math.ceil(n / WORKGROUP_SIZE)

    const inputBuf = engine.acquireBuffer(
      "reduce-input",
      currentData.byteLength,
      GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
    )
    const outputBuf = engine.acquireBuffer(
      "reduce-output",
      numWorkgroups * 4,
      GPUBufferUsage.STORAGE |
        GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.COPY_DST
    )
    const paramsBuf = engine.acquireBuffer(
      "reduce-params",
      16,
      GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    )

    const params = new Uint32Array([n, opMap[op], 0, 0])
    engine.writeBuffer(inputBuf, currentData)
    engine.writeBuffer(paramsBuf, params)

    const bindGroup = engine.createBindGroup(pipeline, [
      { binding: 0, resource: { buffer: inputBuf } },
      { binding: 1, resource: { buffer: outputBuf } },
      { binding: 2, resource: { buffer: paramsBuf } },
    ])

    currentData = await engine.dispatchAndRead(
      [
        {
          pipeline,
          bindGroup,
          workgroupCountX: numWorkgroups,
        },
      ],
      outputBuf,
      numWorkgroups * 4
    )

    engine.releaseBuffer(inputBuf)
    engine.releaseBuffer(outputBuf)
    engine.releaseBuffer(paramsBuf)
  }

  return currentData[0]
}

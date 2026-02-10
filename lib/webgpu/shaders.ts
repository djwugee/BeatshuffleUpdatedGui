/**
 * WGSL Compute Shaders
 *
 * Production WGSL shaders for:
 * - Matrix multiplication (tiled, coalesced memory access)
 * - FFT (radix-2 Cooley-Tukey, in-place, bit-reversal)
 * - 1D Convolution with configurable kernel
 * - Element-wise operations (ReLU, sigmoid, tanh, GELU)
 * - Spectral noise gate (for audio denoising)
 * - Reduction (sum, max, min)
 * - Softmax
 */

export const WORKGROUP_SIZE = 256
export const TILE_SIZE = 16

export const matMulShader = /* wgsl */ `
struct Dimensions {
  M: u32,
  N: u32,
  K: u32,
  _pad: u32,
}

@group(0) @binding(0) var<storage, read> a: array<f32>;
@group(0) @binding(1) var<storage, read> b: array<f32>;
@group(0) @binding(2) var<storage, read_write> result: array<f32>;
@group(0) @binding(3) var<uniform> dims: Dimensions;

var<workgroup> tileA: array<array<f32, ${TILE_SIZE}>, ${TILE_SIZE}>;
var<workgroup> tileB: array<array<f32, ${TILE_SIZE}>, ${TILE_SIZE}>;

@compute @workgroup_size(${TILE_SIZE}, ${TILE_SIZE})
fn matmul(
  @builtin(global_invocation_id) gid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>,
  @builtin(workgroup_id) wid: vec3<u32>,
) {
  let row = wid.y * ${TILE_SIZE}u + lid.y;
  let col = wid.x * ${TILE_SIZE}u + lid.x;
  let M = dims.M;
  let N = dims.N;
  let K = dims.K;

  var sum: f32 = 0.0;
  let numTiles = (K + ${TILE_SIZE}u - 1u) / ${TILE_SIZE}u;

  for (var t: u32 = 0u; t < numTiles; t = t + 1u) {
    let tiledCol = t * ${TILE_SIZE}u + lid.x;
    let tiledRow = t * ${TILE_SIZE}u + lid.y;

    if (row < M && tiledCol < K) {
      tileA[lid.y][lid.x] = a[row * K + tiledCol];
    } else {
      tileA[lid.y][lid.x] = 0.0;
    }

    if (tiledRow < K && col < N) {
      tileB[lid.y][lid.x] = b[tiledRow * N + col];
    } else {
      tileB[lid.y][lid.x] = 0.0;
    }

    workgroupBarrier();

    for (var k: u32 = 0u; k < ${TILE_SIZE}u; k = k + 1u) {
      sum = sum + tileA[lid.y][k] * tileB[k][lid.x];
    }

    workgroupBarrier();
  }

  if (row < M && col < N) {
    result[row * N + col] = sum;
  }
}
`

export const fftShader = /* wgsl */ `
struct FFTParams {
  n: u32,
  stage: u32,
  direction: f32,
  _pad: u32,
}

@group(0) @binding(0) var<storage, read_write> real: array<f32>;
@group(0) @binding(1) var<storage, read_write> imag: array<f32>;
@group(0) @binding(2) var<uniform> params: FFTParams;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn fft_stage(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  let n = params.n;
  let stage = params.stage;
  let dir = params.direction;

  if (idx >= n / 2u) {
    return;
  }

  let block_size = 1u << (stage + 1u);
  let half_block = 1u << stage;
  let block_idx = idx / half_block;
  let inner_idx = idx % half_block;

  let top_idx = block_idx * block_size + inner_idx;
  let bot_idx = top_idx + half_block;

  if (top_idx >= n || bot_idx >= n) {
    return;
  }

  let angle = dir * 2.0 * 3.14159265358979323846 * f32(inner_idx) / f32(block_size);
  let cos_a = cos(angle);
  let sin_a = sin(angle);

  let tr = real[bot_idx] * cos_a - imag[bot_idx] * sin_a;
  let ti = real[bot_idx] * sin_a + imag[bot_idx] * cos_a;

  let ar = real[top_idx];
  let ai = imag[top_idx];

  real[top_idx] = ar + tr;
  imag[top_idx] = ai + ti;
  real[bot_idx] = ar - tr;
  imag[bot_idx] = ai - ti;
}
`

export const bitReversalShader = /* wgsl */ `
struct BitRevParams {
  n: u32,
  log_n: u32,
  _pad0: u32,
  _pad1: u32,
}

@group(0) @binding(0) var<storage, read> input_real: array<f32>;
@group(0) @binding(1) var<storage, read> input_imag: array<f32>;
@group(0) @binding(2) var<storage, read_write> output_real: array<f32>;
@group(0) @binding(3) var<storage, read_write> output_imag: array<f32>;
@group(0) @binding(4) var<uniform> params: BitRevParams;

fn reverse_bits(x: u32, bits: u32) -> u32 {
  var v = x;
  var r: u32 = 0u;
  for (var i: u32 = 0u; i < bits; i = i + 1u) {
    r = (r << 1u) | (v & 1u);
    v = v >> 1u;
  }
  return r;
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn bit_reversal(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.n) {
    return;
  }
  let rev = reverse_bits(idx, params.log_n);
  output_real[idx] = input_real[rev];
  output_imag[idx] = input_imag[rev];
}
`

export const convolution1DShader = /* wgsl */ `
struct ConvParams {
  input_len: u32,
  kernel_len: u32,
  output_len: u32,
  _pad: u32,
}

@group(0) @binding(0) var<storage, read> input_data: array<f32>;
@group(0) @binding(1) var<storage, read> kernel_data: array<f32>;
@group(0) @binding(2) var<storage, read_write> output_data: array<f32>;
@group(0) @binding(3) var<uniform> conv_params: ConvParams;

var<workgroup> shared_input: array<f32, ${WORKGROUP_SIZE + 256}>;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn conv1d(
  @builtin(global_invocation_id) gid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>,
  @builtin(workgroup_id) wid: vec3<u32>,
) {
  let out_idx = gid.x;
  let kernel_len = conv_params.kernel_len;
  let input_len = conv_params.input_len;
  let output_len = conv_params.output_len;
  let half_kernel = kernel_len / 2u;

  let load_start = wid.x * ${WORKGROUP_SIZE}u;
  let total_load = ${WORKGROUP_SIZE}u + kernel_len - 1u;

  for (var i = lid.x; i < total_load; i = i + ${WORKGROUP_SIZE}u) {
    let global_pos = load_start + i;
    if (global_pos < input_len + half_kernel && global_pos >= half_kernel) {
      shared_input[i] = input_data[global_pos - half_kernel];
    } else {
      shared_input[i] = 0.0;
    }
  }

  workgroupBarrier();

  if (out_idx >= output_len) {
    return;
  }

  var sum: f32 = 0.0;
  for (var k: u32 = 0u; k < kernel_len; k = k + 1u) {
    let shared_idx = lid.x + k;
    if (shared_idx < ${WORKGROUP_SIZE + 256}u) {
      sum = sum + shared_input[shared_idx] * kernel_data[k];
    }
  }
  output_data[out_idx] = sum;
}
`

export const activationShader = /* wgsl */ `
struct ActivationParams {
  n: u32,
  activation_type: u32, // 0=ReLU, 1=Sigmoid, 2=Tanh, 3=GELU
  _pad0: u32,
  _pad1: u32,
}

@group(0) @binding(0) var<storage, read_write> data: array<f32>;
@group(0) @binding(1) var<uniform> params: ActivationParams;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn activate(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.n) {
    return;
  }

  let x = data[idx];

  switch params.activation_type {
    case 0u: { // ReLU
      data[idx] = max(x, 0.0);
    }
    case 1u: { // Sigmoid
      data[idx] = 1.0 / (1.0 + exp(-x));
    }
    case 2u: { // Tanh
      data[idx] = tanh(x);
    }
    case 3u: { // GELU approximation
      let cdf = 0.5 * (1.0 + tanh(0.7978845608 * (x + 0.044715 * x * x * x)));
      data[idx] = x * cdf;
    }
    default: {
      // Identity
    }
  }
}
`

export const spectralNoiseGateShader = /* wgsl */ `
struct NoiseGateParams {
  n: u32,
  threshold: f32,
  reduction: f32,
  attack_coeff: f32,
}

@group(0) @binding(0) var<storage, read_write> real: array<f32>;
@group(0) @binding(1) var<storage, read_write> imag: array<f32>;
@group(0) @binding(2) var<storage, read> noise_profile: array<f32>;
@group(0) @binding(3) var<uniform> params: NoiseGateParams;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn noise_gate(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.n) {
    return;
  }

  let r = real[idx];
  let i = imag[idx];
  let magnitude = sqrt(r * r + i * i);
  let noise_mag = noise_profile[idx];
  let threshold_val = noise_mag * params.threshold;

  var gain: f32 = 1.0;
  if (magnitude < threshold_val) {
    gain = params.reduction;
  } else if (magnitude < threshold_val * 2.0) {
    let t = (magnitude - threshold_val) / threshold_val;
    gain = params.reduction + t * (1.0 - params.reduction);
  }

  gain = max(gain, params.reduction);

  real[idx] = r * gain;
  imag[idx] = i * gain;
}
`

export const reductionShader = /* wgsl */ `
struct ReduceParams {
  n: u32,
  op: u32, // 0=sum, 1=max, 2=min
  _pad0: u32,
  _pad1: u32,
}

@group(0) @binding(0) var<storage, read> input_data: array<f32>;
@group(0) @binding(1) var<storage, read_write> output_data: array<f32>;
@group(0) @binding(2) var<uniform> params: ReduceParams;

var<workgroup> shared_data: array<f32, ${WORKGROUP_SIZE}>;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn reduce(
  @builtin(global_invocation_id) gid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>,
  @builtin(workgroup_id) wid: vec3<u32>,
) {
  let idx = gid.x;
  let local_idx = lid.x;

  if (idx < params.n) {
    shared_data[local_idx] = input_data[idx];
  } else {
    switch params.op {
      case 0u: { shared_data[local_idx] = 0.0; }
      case 1u: { shared_data[local_idx] = -3.4028235e+38; }
      case 2u: { shared_data[local_idx] = 3.4028235e+38; }
      default: { shared_data[local_idx] = 0.0; }
    }
  }

  workgroupBarrier();

  for (var stride: u32 = ${WORKGROUP_SIZE}u / 2u; stride > 0u; stride = stride / 2u) {
    if (local_idx < stride) {
      switch params.op {
        case 0u: {
          shared_data[local_idx] = shared_data[local_idx] + shared_data[local_idx + stride];
        }
        case 1u: {
          shared_data[local_idx] = max(shared_data[local_idx], shared_data[local_idx + stride]);
        }
        case 2u: {
          shared_data[local_idx] = min(shared_data[local_idx], shared_data[local_idx + stride]);
        }
        default: {}
      }
    }
    workgroupBarrier();
  }

  if (local_idx == 0u) {
    output_data[wid.x] = shared_data[0];
  }
}
`

export const softmaxShader = /* wgsl */ `
struct SoftmaxParams {
  n: u32,
  max_val: f32,
  sum_exp: f32,
  _pad: u32,
}

@group(0) @binding(0) var<storage, read_write> data: array<f32>;
@group(0) @binding(1) var<uniform> params: SoftmaxParams;

@compute @workgroup_size(${WORKGROUP_SIZE})
fn softmax_exp_subtract(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.n) {
    return;
  }
  data[idx] = exp(data[idx] - params.max_val);
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn softmax_normalize(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.n) {
    return;
  }
  data[idx] = data[idx] / params.sum_exp;
}
`

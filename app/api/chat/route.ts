/**
 * Chat API Route - Real-time LLM streaming with Groq
 * Handles multi-turn conversations with function calling and tool support
 */

import { createGroq } from '@ai-sdk/groq'
import { streamText, tool } from 'ai'
import { z } from 'zod'

const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
})

/**
 * Tool definitions for the chat agent
 */
const tools = {
  /**
   * Search for information
   */
  search: tool({
    description: 'Search for information on the web or knowledge base',
    parameters: z.object({
      query: z.string().describe('The search query'),
      limit: z.number().optional().describe('Max results to return'),
    }),
    execute: async ({ query, limit = 5 }) => {
      // In production, integrate with real search API
      return {
        results: [
          {
            title: `Result for "${query}"`,
            snippet: 'Mock search result for demonstration',
            url: '#',
          },
        ],
        totalResults: 1,
      }
    },
  }),

  /**
   * Analyze audio properties
   */
  analyzeAudio: tool({
    description: 'Analyze audio file properties and metadata',
    parameters: z.object({
      filename: z.string().describe('Audio file name'),
      duration: z.number().describe('Duration in seconds'),
    }),
    execute: async ({ filename, duration }) => {
      return {
        file: filename,
        duration,
        format: filename.split('.').pop() || 'unknown',
        analysis: {
          noise_level: Math.random() * 100,
          signal_quality: 'good',
          recommendations: ['Consider denoising', 'Normalization recommended'],
        },
      }
    },
  }),

  /**
   * Get workflow status
   */
  getWorkflowStatus: tool({
    description: 'Get the current status of an inference workflow',
    parameters: z.object({
      workflowId: z.string().describe('The workflow ID'),
    }),
    execute: async ({ workflowId }) => {
      return {
        id: workflowId,
        status: 'running',
        progress: 65,
        currentStep: 'Spectral subtraction',
        eta: '15 seconds',
      }
    },
  }),

  /**
   * List available models
   */
  listModels: tool({
    description: 'List available AI models and their capabilities',
    parameters: z.object({
      category: z.enum(['audio', 'text', 'vision']).optional(),
    }),
    execute: async ({ category }) => {
      const models = {
        audio: ['Whisper', 'Speect-to-Text'],
        text: ['Llama 3.3', 'GPT variants'],
        vision: ['DALL-E 3', 'Vision transformers'],
      }

      return {
        models: category ? models[category as keyof typeof models] : Object.values(models).flat(),
      }
    },
  }),
}

/**
 * System prompt for the AI assistant
 */
const systemPrompt = `You are an advanced AI assistant specialized in audio processing, transcription, and machine learning inference. You have access to GPU-accelerated processing capabilities and can help users with:

1. Audio Analysis & Enhancement
   - Audio denoising and restoration
   - Spectral analysis and visualization
   - Noise profile estimation
   - Real-time waveform analysis

2. Transcription & Translation
   - Audio transcription with high accuracy
   - Multi-language support
   - Speaker diarization

3. Workflow Management
   - Creating and monitoring inference pipelines
   - Performance optimization
   - Resource allocation

4. Performance Monitoring
   - GPU utilization tracking
   - Processing speed metrics
   - Quality metrics reporting

You have tools available to search information, analyze audio files, check workflow status, and list available models. 

When responding:
- Be technical but clear
- Provide specific numbers and metrics when relevant
- Suggest optimizations when appropriate
- Explain trade-offs between quality and speed

Current System Status:
- WebGPU: Available
- CPU Workers: 4 active
- Memory: 2GB / 8GB available`

export async function POST(req: Request) {
  try {
    const { messages } = await req.json()

    if (!messages || !Array.isArray(messages)) {
      return new Response(
        JSON.stringify({
          error: 'Invalid request: messages array required',
        }),
        { status: 400 }
      )
    }

    /**
     * Stream the response with tools
     */
    const result = streamText({
      model: groq('llama-3.3-70b-versatile'),
      system: systemPrompt,
      messages,
      tools,
      maxSteps: 5, // Allow multi-step tool execution
      temperature: 0.7,
      topP: 0.95,
      maxTokens: 2048,
    })

    return result.toDataStreamResponse()
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error'
    console.error('[Chat API Error]', error)

    return new Response(
      JSON.stringify({
        error: message,
      }),
      { status: 500 }
    )
  }
}

export const runtime = 'nodejs'
export const maxDuration = 60

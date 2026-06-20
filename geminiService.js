// src/services/geminiService.js
// Uses the Gemini REST API

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY?.trim()
const GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL?.trim() || 'gemini-2.5-flash'
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`

const SYSTEM_PROMPT = `You are NexusAI, an intelligent and friendly AI assistant. You are helpful, knowledgeable, and concise. 
You assist with:
- Educational topics: explaining concepts, answering academic questions, helping students learn
- General knowledge and information
- Problem-solving and critical thinking
- Coding help and technical questions
- Creative writing and brainstorming

Formatting:
- Use markdown for code blocks, lists, and emphasis when appropriate
- Keep responses clear and well-structured
- Be conversational but professional
- If you don't know something, say so honestly`

function ensureGeminiConfigured() {
  if (!GEMINI_API_KEY) {
    throw new Error('Gemini API key is missing. Add VITE_GEMINI_API_KEY to your .env file, then restart the dev server.')
  }
}

function getGeminiText(data) {
  return data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || '')
    .join('') || ''
}

function getGeminiError(data, fallback = 'Gemini did not return a response.') {
  const blockedReason = data.promptFeedback?.blockReason
  const finishReason = data.candidates?.[0]?.finishReason

  if (blockedReason) return `Gemini blocked this request: ${blockedReason}`
  if (finishReason && finishReason !== 'STOP') return `Gemini stopped responding: ${finishReason}`
  return fallback
}

/**
 * Send a message to Gemini and get a streaming response
 * @param {Array} conversationHistory - Array of {role, content} objects
 * @param {string} userMessage - The latest user message
 * @param {Function} onChunk - Callback called with each text chunk
 * @returns {Promise<string>} Full response text
 */
export async function sendMessage(conversationHistory, userMessage, onChunk) {
  ensureGeminiConfigured()

  // Build contents array for Gemini (alternating user/model)
  const contents = []

  // Add conversation history
  for (const msg of conversationHistory) {
    contents.push({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })
  }

  // Add current user message
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }],
  })

  const payload = {
    system_instruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents,
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 2048,
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
    ],
  }

  try {
    // Use streaming endpoint
    const streamUrl = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`
    
    const response = await fetch(streamUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const err = await response.json().catch(() => ({}))
      throw new Error(err.error?.message || `API Error: ${response.status}`)
    }

    // Parse SSE stream
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let fullText = ''
    let buffer = ''
    let lastData = null

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const jsonStr = line.slice(6).trim()
          if (!jsonStr || jsonStr === '[DONE]') continue
          try {
            const data = JSON.parse(jsonStr)
            lastData = data
            const text = getGeminiText(data)
            if (text) {
              fullText += text
              if (onChunk) onChunk(text)
            }
          } catch {
            // Skip malformed JSON lines
          }
        }
      }
    }

    if (buffer.trim().startsWith('data: ')) {
      const jsonStr = buffer.slice(6).trim()
      if (jsonStr && jsonStr !== '[DONE]') {
        const data = JSON.parse(jsonStr)
        lastData = data
        const text = getGeminiText(data)
        if (text) {
          fullText += text
          if (onChunk) onChunk(text)
        }
      }
    }

    if (!fullText.trim()) {
      throw new Error(getGeminiError(lastData || {}, 'Gemini returned an empty response. Try rephrasing your question or check your API key/model access.'))
    }

    return fullText
  } catch (error) {
    console.error('Gemini API Error:', error)
    throw error
  }
}

/**
 * Generate a concise title for a chat session based on first message
 */
export async function generateChatTitle(firstMessage) {
  if (!GEMINI_API_KEY) return 'New Chat'

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{ text: `Generate a very short title (3-5 words max) for a chat that starts with: "${firstMessage}". Return ONLY the title, no quotes, no explanation.` }],
        }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 20 },
      }),
    })
    const data = await response.json()
    if (!response.ok) return 'New Chat'

    return getGeminiText(data).trim().replace(/^["']|["']$/g, '') || 'New Chat'
  } catch {
    return 'New Chat'
  }
}

// ============================================
// services/llmService.js
// Handles all communication with OpenRouter API
// ============================================
const axios = require('axios');

const BASE_URL = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1';
const MODEL    = process.env.OPENROUTER_MODEL    || 'meta-llama/llama-3.1-8b-instruct';

/**
 * Send a prompt to the LLM and get a structured response.
 * @param {string} systemPrompt - Instructions telling the LLM its role
 * @param {string} userPrompt   - The actual input/question
 * @returns {string} The raw text response from the model
 */
async function callLLM(systemPrompt, userPrompt) {
  const response = await axios.post(
    `${BASE_URL}/chat/completions`,
    {
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt   }
      ],
      temperature: 0.3,       // lower = more deterministic JSON output
      max_tokens: 1500
    },
    {
      headers: {
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',  // required by OpenRouter
        'X-Title': 'Enterprise Agents Demo'
      },
      timeout: 30000 // 30 second timeout
    }
  );

  // Extract the text content from the response
  const content = response.data.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty response from LLM');
  return content;
}

/**
 * Parse JSON safely from LLM output.
 * LLMs sometimes wrap JSON in markdown code fences — we strip those.
 * Handles JSON with trailing text by finding matching brackets.
 */
function parseLLMJson(text) {
  // Remove markdown code fences like ```json ... ```
  let cleaned = text
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Find the first { or [ to locate the JSON start
  const jsonStart = cleaned.search(/[{[]/);
  if (jsonStart === -1) throw new Error('No JSON found in LLM response');

  // Extract and parse JSON, handling potential trailing text
  let jsonStr = cleaned.slice(jsonStart);
  let depthBrace = 0;
  let depthBracket = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = 0; i < jsonStr.length; i++) {
    const char = jsonStr[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"') {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '{') depthBrace++;
    if (char === '}') {
      depthBrace--;
      if (depthBrace === 0 && depthBracket === 0) {
        // Found the end of the JSON object
        jsonStr = jsonStr.slice(0, i + 1);
        break;
      }
    }
    
    if (char === '[') depthBracket++;
    if (char === ']') {
      depthBracket--;
      if (depthBrace === 0 && depthBracket === 0) {
        // Found the end of the JSON array
        jsonStr = jsonStr.slice(0, i + 1);
        break;
      }
    }
  }

  // Clean up string content to remove problematic characters
  // Replace unescaped quotes and control characters within strings
  jsonStr = jsonStr.replace(/"([^"\\]|\\.)*"/g, (match) => {
    // For each string in the JSON, escape any problematic control characters
    return match
      .replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F]/g, ' ') // Replace control chars with space
      .replace(/\n/g, '\\n')  // Escape newlines
      .replace(/\r/g, '\\r')  // Escape carriage returns
      .replace(/\t/g, '\\t'); // Escape tabs
  });

  return JSON.parse(jsonStr);
}

module.exports = { callLLM, parseLLMJson };

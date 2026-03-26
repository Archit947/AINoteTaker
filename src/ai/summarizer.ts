// ============================================
// Summarizer — Gemini AI Meeting Summary
// ============================================

import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env';
import { SummaryResult } from '../types';

let genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) {
    if (!env.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is required. Get one at https://aistudio.google.com');
    }
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  }
  return genAI;
}

const MODEL_NAME = 'gemini-2.0-flash';

/**
 * Generate a meeting summary from transcript text
 */
export async function generateSummary(transcript: string): Promise<SummaryResult> {
  console.log('📝 Generating meeting summary...');

  const ai = getGenAI();
  const model = ai.getGenerativeModel({ model: MODEL_NAME });

  const prompt = `You are an expert meeting analyst. Analyze the following meeting transcript and provide a comprehensive summary.

MEETING TRANSCRIPT:
---
${transcript}
---

Respond with a valid JSON object in this exact format:
{
  "key_points": [
    "Key discussion point 1",
    "Key discussion point 2",
    "Key discussion point 3"
  ],
  "decisions": [
    "Decision that was made 1",
    "Decision that was made 2"
  ],
  "overall_summary": "A comprehensive 3-5 sentence summary of the entire meeting, covering the main topics discussed, key outcomes, and overall context."
}

RULES:
- Extract 3-8 key discussion points
- Extract all decisions made during the meeting
- Write a clear, professional overall summary
- Be specific and include names/details when mentioned
- If no clear decisions were made, provide an empty array for decisions
- Return ONLY the JSON object, no markdown formatting or code blocks`;

  const result = await model.generateContent(prompt);
  const responseText = result.response.text();

  // Parse JSON from response (handle potential markdown wrapping)
  const jsonStr = responseText
    .replace(/```json\n?/g, '')
    .replace(/```\n?/g, '')
    .trim();

  try {
    const parsed = JSON.parse(jsonStr) as SummaryResult;
    console.log(
      `   ✅ Summary generated: ${parsed.key_points.length} key points, ${parsed.decisions.length} decisions`
    );
    return parsed;
  } catch (parseError) {
    console.error('   ⚠️ Failed to parse summary JSON, using fallback');
    return {
      key_points: ['Meeting summary generation completed but parsing failed'],
      decisions: [],
      overall_summary: responseText.substring(0, 1000),
    };
  }
}

export { MODEL_NAME };

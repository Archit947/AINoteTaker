// ============================================
// Task Extractor — Gemini AI Action Items
// ============================================

import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env';
import { TaskExtractionResult } from '../types';

let genAI: GoogleGenerativeAI | null = null;

function getGenAI(): GoogleGenerativeAI {
  if (!genAI) {
    if (!env.geminiApiKey) {
      throw new Error('GEMINI_API_KEY is required.');
    }
    genAI = new GoogleGenerativeAI(env.geminiApiKey);
  }
  return genAI;
}

const MODEL_NAME = 'gemini-2.0-flash';

/**
 * Extract action items / tasks from a meeting transcript
 */
export async function extractTasks(transcript: string): Promise<TaskExtractionResult> {
  console.log('✅ Extracting action items from transcript...');

  const ai = getGenAI();
  const model = ai.getGenerativeModel({ model: MODEL_NAME });

  const prompt = `You are an expert meeting analyst specialized in identifying action items and tasks. Analyze the following meeting transcript carefully and extract all tasks that were assigned, discussed, or agreed upon.

MEETING TRANSCRIPT:
---
${transcript}
---

Respond with a valid JSON object in this exact format:
{
  "tasks": [
    {
      "description": "Clear description of the task or action item",
      "assigned_to": "Name of person responsible (or 'Unassigned' if not clear)",
      "priority": "high|medium|low",
      "due_date": "YYYY-MM-DD or null if no date mentioned"
    }
  ]
}

RULES:
- Extract ALL action items mentioned explicitly or implicitly
- Identify who is responsible for each task
- Assign priority: "high" for urgent/critical items, "medium" for standard tasks, "low" for nice-to-haves
- Include the due date if a deadline was mentioned, otherwise set to null
- If someone says "I'll do X" or "Can you handle Y", that's an action item
- Be specific in task descriptions, include relevant context
- If no tasks were identified, return an empty tasks array
- Return ONLY the JSON object, no markdown formatting or code blocks`;

  const result = await model.generateContent(prompt);
  const responseText = result.response.text();

  // Parse JSON from response
  const jsonStr = responseText
    .replace(/```json\n?/g, '')
    .replace(/```\n?/g, '')
    .trim();

  try {
    const parsed = JSON.parse(jsonStr) as TaskExtractionResult;
    console.log(`   ✅ Extracted ${parsed.tasks.length} action items`);
    return parsed;
  } catch (parseError) {
    console.error('   ⚠️ Failed to parse task extraction JSON');
    return { tasks: [] };
  }
}

// ============================================
// MOM Generator — Minutes of Meeting
// ============================================

import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env';
import { MOMResult, SummaryResult, TaskExtractionResult } from '../types';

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
 * Generate a formal Minutes of Meeting (MOM) document
 */
export async function generateMOM(
  transcript: string,
  summary: SummaryResult,
  tasks: TaskExtractionResult,
  meetingTitle: string,
  meetingDate: string
): Promise<MOMResult> {
  console.log('📄 Generating Minutes of Meeting (MOM)...');

  const ai = getGenAI();
  const model = ai.getGenerativeModel({ model: MODEL_NAME });

  const tasksFormatted = tasks.tasks
    .map(
      (t, i) =>
        `${i + 1}. ${t.description} — Assigned to: ${t.assigned_to} | Priority: ${t.priority}${t.due_date ? ` | Due: ${t.due_date}` : ''}`
    )
    .join('\n');

  const prompt = `You are a professional meeting secretary. Generate a comprehensive, well-formatted Minutes of Meeting (MOM) document based on the following information.

MEETING TITLE: ${meetingTitle}
MEETING DATE: ${meetingDate}

MEETING TRANSCRIPT:
---
${transcript.substring(0, 8000)}
---

MEETING SUMMARY:
- Key Points: ${summary.key_points.join('; ')}
- Decisions: ${summary.decisions.join('; ')}
- Overall Summary: ${summary.overall_summary}

ACTION ITEMS IDENTIFIED:
${tasksFormatted || 'No specific action items identified'}

Generate a formal MOM document in Markdown format with the following sections:

1. **Meeting Header** (title, date, reference number)
2. **Attendees** (extract from transcript - list all speakers/names mentioned)
3. **Agenda Items** (derive from discussion topics)
4. **Discussion Points** (detailed discussion summary by topic)
5. **Decisions Made** (clear list of all decisions)
6. **Action Items** (table format with Task | Assigned To | Priority | Due Date)
7. **Next Steps** (any follow-up items or next meeting topics)
8. **Meeting Adjourned** (end time if mentioned)

Also respond with a JSON block at the very end in this format:
\`\`\`json
{
  "attendees": ["Name 1", "Name 2"],
  "agenda_items": ["Topic 1", "Topic 2"]
}
\`\`\`

RULES:
- Be professional and formal in tone
- Include all relevant details from the transcript
- Use proper Markdown formatting
- Make the document ready for distribution
- If attendee names aren't clear, use speaker labels (Speaker 0, Speaker 1, etc.)`;

  const result = await model.generateContent(prompt);
  const responseText = result.response.text();

  // Extract JSON metadata from the response
  let attendees: string[] = [];
  let agendaItems: string[] = [];

  const jsonMatch = responseText.match(/```json\n?([\s\S]*?)\n?```/);
  if (jsonMatch) {
    try {
      const metadata = JSON.parse(jsonMatch[1]);
      attendees = metadata.attendees || [];
      agendaItems = metadata.agenda_items || [];
    } catch { /* parsing failed, use defaults */ }
  }

  // Extract the markdown content (everything before the JSON block)
  let momContent = responseText;
  if (jsonMatch) {
    momContent = responseText.substring(0, responseText.indexOf('```json')).trim();
  }

  console.log(
    `   ✅ MOM generated (${momContent.length} chars, ${attendees.length} attendees, ${agendaItems.length} agenda items)`
  );

  return {
    content: momContent,
    attendees,
    agenda_items: agendaItems,
  };
}

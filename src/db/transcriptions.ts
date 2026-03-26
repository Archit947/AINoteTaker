// ============================================
// Database Operations — Transcriptions
// ============================================

import { getSupabaseAdmin } from '../config/supabase';
import { TranscriptionResult } from '../types';
import { v4 as uuidv4 } from 'uuid';

/**
 * Save a full transcription result to the database
 */
export async function saveTranscription(
  meetingId: string,
  recordingId: string,
  result: TranscriptionResult,
  processingTimeMs: number
) {
  const supabase = getSupabaseAdmin();
  const transcriptionId = uuidv4();

  // Insert transcription record
  const { error: txError } = await supabase.from('transcriptions').insert({
    id: transcriptionId,
    meeting_id: meetingId,
    recording_id: recordingId,
    full_text: result.full_text,
    language: result.language,
    transcription_service: 'deepgram',
    processing_time_ms: processingTimeMs,
    status: 'completed',
  });

  if (txError) throw new Error(`Failed to save transcription: ${txError.message}`);

  // Insert transcript segments in batches
  if (result.segments.length > 0) {
    const segments = result.segments.map((seg) => ({
      id: uuidv4(),
      transcription_id: transcriptionId,
      speaker_label: seg.speaker,
      start_time_ms: seg.start_ms,
      end_time_ms: seg.end_ms,
      text: seg.text,
      confidence: seg.confidence,
    }));

    // Batch insert in chunks of 100
    for (let i = 0; i < segments.length; i += 100) {
      const batch = segments.slice(i, i + 100);
      const { error } = await supabase.from('transcript_segments').insert(batch);
      if (error) console.error(`Failed to insert segment batch: ${error.message}`);
    }
  }

  return transcriptionId;
}

/**
 * Save summary to database
 */
export async function saveSummary(
  meetingId: string,
  summary: { key_points: string[]; decisions: string[]; overall_summary: string },
  model: string
) {
  const supabase = getSupabaseAdmin();

  const { error } = await supabase.from('summaries').insert({
    id: uuidv4(),
    meeting_id: meetingId,
    key_points: JSON.stringify(summary.key_points),
    decisions: JSON.stringify(summary.decisions),
    overall_summary: summary.overall_summary,
    ai_model: model,
  });

  if (error) throw new Error(`Failed to save summary: ${error.message}`);
}

/**
 * Save action items to database
 */
export async function saveActionItems(
  meetingId: string,
  tasks: {
    description: string;
    assigned_to: string;
    priority: string;
    due_date?: string;
  }[]
) {
  const supabase = getSupabaseAdmin();

  const items = tasks.map((task) => ({
    id: uuidv4(),
    meeting_id: meetingId,
    task_description: task.description,
    assigned_to: task.assigned_to || null,
    priority: task.priority || 'medium',
    due_date: task.due_date || null,
    status: 'pending',
  }));

  const { error } = await supabase.from('action_items').insert(items);
  if (error) throw new Error(`Failed to save action items: ${error.message}`);
}

/**
 * Save MOM (Minutes of Meeting) to database
 */
export async function saveMOM(
  meetingId: string,
  mom: { content: string; attendees: string[]; agenda_items: string[] },
  model: string
) {
  const supabase = getSupabaseAdmin();

  const { error } = await supabase.from('meeting_moms').insert({
    id: uuidv4(),
    meeting_id: meetingId,
    content: mom.content,
    attendees: JSON.stringify(mom.attendees),
    agenda_items: JSON.stringify(mom.agenda_items),
    ai_model: model,
  });

  if (error) throw new Error(`Failed to save MOM: ${error.message}`);
}

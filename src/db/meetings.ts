// ============================================
// Database Operations — Meetings CRUD
// ============================================

import { getSupabaseAdmin } from '../config/supabase';
import { Meeting, MeetingStatus, MeetingPlatform } from '../types';
import { v4 as uuidv4 } from 'uuid';

/**
 * Create a new meeting record
 */
export async function createMeeting(data: {
  meeting_url: string;
  title?: string;
  bot_name?: string;
  platform?: MeetingPlatform;
  user_id?: string;
}): Promise<Meeting> {
  const supabase = getSupabaseAdmin();
  const platform = detectPlatform(data.meeting_url);

  // Build insert object — only include fields that have values
  const insertData: Record<string, any> = {
    id: uuidv4(),
    title: data.title || 'Untitled Meeting',
    meeting_url: data.meeting_url,
    platform: data.platform || platform,
    status: 'scheduled',
  };

  // Only add optional fields if they have values
  if (data.bot_name) insertData.bot_name = data.bot_name;
  if (data.user_id) insertData.user_id = data.user_id;

  console.log('📝 Creating meeting record:', JSON.stringify(insertData, null, 2));

  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert(insertData)
    .select()
    .single();

  if (error) {
    console.error('❌ Supabase error:', JSON.stringify(error, null, 2));
    throw new Error(`Failed to create meeting: ${error.message}`);
  }

  console.log('✅ Meeting created:', meeting.id);
  return meeting as Meeting;
}

/**
 * Get a meeting by ID with all related data
 */
export async function getMeeting(meetingId: string): Promise<Meeting | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('meetings')
    .select('*')
    .eq('id', meetingId)
    .single();

  if (error) return null;
  return data as Meeting;
}

/**
 * Get meeting with full details (transcript, summary, tasks, MOM)
 */
export async function getMeetingFull(meetingId: string) {
  const supabase = getSupabaseAdmin();

  const [meetingRes, recordingsRes, transcriptionRes, summaryRes, tasksRes, momRes] =
    await Promise.all([
      supabase.from('meetings').select('*').eq('id', meetingId).single(),
      supabase.from('recordings').select('*').eq('meeting_id', meetingId),
      supabase.from('transcriptions').select('*').eq('meeting_id', meetingId).single(),
      supabase.from('summaries').select('*').eq('meeting_id', meetingId).single(),
      supabase.from('action_items').select('*').eq('meeting_id', meetingId).order('priority'),
      supabase.from('meeting_moms').select('*').eq('meeting_id', meetingId).single(),
    ]);

  if (meetingRes.error) return null;

  // Get transcript segments if transcription exists
  let segments: any[] = [];
  if (transcriptionRes.data?.id) {
    const { data: segs } = await supabase
      .from('transcript_segments')
      .select('*')
      .eq('transcription_id', transcriptionRes.data.id)
      .order('start_time_ms');
    segments = segs || [];
  }

  return {
    meeting: meetingRes.data,
    recordings: recordingsRes.data || [],
    transcription: transcriptionRes.data,
    segments,
    summary: summaryRes.data,
    action_items: tasksRes.data || [],
    mom: momRes.data,
  };
}

/**
 * List all meetings
 */
export async function listMeetings(userId?: string): Promise<Meeting[]> {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from('meetings')
    .select('*')
    .order('created_at', { ascending: false });

  if (userId) {
    query = query.eq('user_id', userId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list meetings: ${error.message}`);
  return (data || []) as Meeting[];
}

/**
 * Update meeting status
 */
export async function updateMeetingStatus(
  meetingId: string,
  status: MeetingStatus,
  extra?: Partial<Meeting>
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('meetings')
    .update({ status, ...extra })
    .eq('id', meetingId);

  if (error) throw new Error(`Failed to update meeting: ${error.message}`);
}

/**
 * Delete a meeting and all associated data
 */
export async function deleteMeeting(meetingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('meetings')
    .delete()
    .eq('id', meetingId);

  if (error) throw new Error(`Failed to delete meeting: ${error.message}`);
}

/**
 * Detect meeting platform from URL
 */
export function detectPlatform(url: string): MeetingPlatform {
  if (url.includes('zoom.us') || url.includes('zoom.com')) return 'zoom';
  if (url.includes('meet.google.com')) return 'google-meet';
  return 'unknown';
}

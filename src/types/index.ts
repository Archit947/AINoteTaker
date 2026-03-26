// ============================================
// TypeScript Interfaces for AI Meeting Bot
// ============================================

export type MeetingPlatform = 'zoom' | 'google-meet' | 'unknown';

export type MeetingStatus =
  | 'scheduled'
  | 'joining'
  | 'recording'
  | 'processing'
  | 'transcribing'
  | 'summarizing'
  | 'completed'
  | 'failed';

export type ActionItemPriority = 'high' | 'medium' | 'low';

// --- Database Models ---

export interface Meeting {
  id: string;
  title: string;
  meeting_url: string;
  platform: MeetingPlatform;
  status: MeetingStatus;
  bot_name: string;
  scheduled_at?: string;
  started_at?: string;
  ended_at?: string;
  duration_seconds?: number;
  created_at: string;
  updated_at: string;
  user_id?: string;
}

export interface Recording {
  id: string;
  meeting_id: string;
  file_path: string;
  file_name: string;
  file_type: 'audio' | 'video';
  mime_type: string;
  file_size?: number;
  duration_seconds?: number;
  storage_url?: string;
  created_at: string;
}

export interface Transcription {
  id: string;
  meeting_id: string;
  recording_id: string;
  full_text: string;
  language: string;
  transcription_service: string;
  processing_time_ms?: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  created_at: string;
}

export interface TranscriptSegment {
  id: string;
  transcription_id: string;
  speaker_label: string;
  speaker_name?: string;
  start_time_ms: number;
  end_time_ms: number;
  text: string;
  confidence?: number;
}

export interface Summary {
  id: string;
  meeting_id: string;
  key_points: string[];
  decisions: string[];
  overall_summary: string;
  ai_model: string;
  created_at: string;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  task_description: string;
  assigned_to?: string;
  priority: ActionItemPriority;
  due_date?: string;
  status: 'pending' | 'in_progress' | 'completed';
  created_at: string;
}

export interface MeetingMOM {
  id: string;
  meeting_id: string;
  content: string; // Markdown formatted MOM
  attendees: string[];
  agenda_items: string[];
  ai_model: string;
  created_at: string;
}

// --- API Request/Response Types ---

export interface JoinMeetingRequest {
  meeting_url: string;
  title?: string;
  bot_name?: string;
}

export interface JoinMeetingResponse {
  meeting_id: string;
  status: MeetingStatus;
  message: string;
}

export interface BotStatus {
  meeting_id: string;
  status: MeetingStatus;
  is_recording: boolean;
  duration_seconds?: number;
  error?: string;
}

// --- AI Processing Types ---

export interface TranscriptionResult {
  full_text: string;
  segments: {
    speaker: string;
    start_ms: number;
    end_ms: number;
    text: string;
    confidence: number;
  }[];
  language: string;
  duration_ms: number;
}

export interface SummaryResult {
  key_points: string[];
  decisions: string[];
  overall_summary: string;
}

export interface TaskExtractionResult {
  tasks: {
    description: string;
    assigned_to: string;
    priority: ActionItemPriority;
    due_date?: string;
  }[];
}

export interface MOMResult {
  content: string;
  attendees: string[];
  agenda_items: string[];
}

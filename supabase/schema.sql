-- ============================================
-- AI Meeting Bot — Supabase Database Schema
-- ============================================
-- Run this SQL in your Supabase SQL Editor to create all tables.

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. Meetings Table
-- ============================================
CREATE TABLE IF NOT EXISTS meetings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL DEFAULT 'Untitled Meeting',
  meeting_url TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'unknown', -- 'zoom', 'google-meet', 'unknown'
  status TEXT NOT NULL DEFAULT 'scheduled',  -- 'scheduled','joining','recording','processing','transcribing','summarizing','completed','failed'
  bot_name TEXT NOT NULL DEFAULT 'AI Meeting Bot',
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  error_message TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 2. Recordings Table
-- ============================================
CREATE TABLE IF NOT EXISTS recordings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,         -- path in Supabase Storage
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'video', -- 'audio' | 'video'
  mime_type TEXT NOT NULL DEFAULT 'video/webm',
  file_size BIGINT,
  duration_seconds INTEGER,
  storage_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 3. Transcriptions Table
-- ============================================
CREATE TABLE IF NOT EXISTS transcriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  recording_id UUID REFERENCES recordings(id) ON DELETE SET NULL,
  full_text TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'en',
  transcription_service TEXT NOT NULL DEFAULT 'deepgram',
  processing_time_ms INTEGER,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending','processing','completed','failed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 4. Transcript Segments Table
-- ============================================
CREATE TABLE IF NOT EXISTS transcript_segments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  transcription_id UUID NOT NULL REFERENCES transcriptions(id) ON DELETE CASCADE,
  speaker_label TEXT NOT NULL DEFAULT 'Speaker 0',
  speaker_name TEXT,
  start_time_ms INTEGER NOT NULL DEFAULT 0,
  end_time_ms INTEGER NOT NULL DEFAULT 0,
  text TEXT NOT NULL DEFAULT '',
  confidence NUMERIC
);

-- Index for fast segment lookups
CREATE INDEX IF NOT EXISTS idx_segments_transcription ON transcript_segments(transcription_id);
CREATE INDEX IF NOT EXISTS idx_segments_time ON transcript_segments(start_time_ms);

-- ============================================
-- 5. Summaries Table
-- ============================================
CREATE TABLE IF NOT EXISTS summaries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  key_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  overall_summary TEXT NOT NULL DEFAULT '',
  ai_model TEXT NOT NULL DEFAULT 'gemini-2.0-flash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 6. Action Items Table
-- ============================================
CREATE TABLE IF NOT EXISTS action_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  task_description TEXT NOT NULL,
  assigned_to TEXT,
  priority TEXT NOT NULL DEFAULT 'medium', -- 'high','medium','low'
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending',  -- 'pending','in_progress','completed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for filtering by meeting
CREATE INDEX IF NOT EXISTS idx_action_items_meeting ON action_items(meeting_id);

-- ============================================
-- 7. Meeting MOMs (Minutes of Meeting)
-- ============================================
CREATE TABLE IF NOT EXISTS meeting_moms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',  -- Markdown formatted MOM
  attendees JSONB NOT NULL DEFAULT '[]'::jsonb,
  agenda_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_model TEXT NOT NULL DEFAULT 'gemini-2.0-flash',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================
-- 8. Updated_at trigger function
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to meetings
DROP TRIGGER IF EXISTS meetings_updated_at ON meetings;
CREATE TRIGGER meetings_updated_at
  BEFORE UPDATE ON meetings
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Apply trigger to transcriptions
DROP TRIGGER IF EXISTS transcriptions_updated_at ON transcriptions;
CREATE TRIGGER transcriptions_updated_at
  BEFORE UPDATE ON transcriptions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 9. Create Storage Bucket (run manually)
-- ============================================
-- In Supabase Dashboard:
-- 1. Go to Storage → Create bucket
-- 2. Name: "meeting-recordings"
-- 3. Set to public or private based on preference
-- 4. Set file size limit to 500MB

-- ============================================
-- 10. Row Level Security (RLS) Policies
-- ============================================
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE transcript_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE summaries ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_moms ENABLE ROW LEVEL SECURITY;

-- Allow service role full access (for the bot backend)
-- These policies allow the server-side service role key to manage all data
CREATE POLICY "Service role full access" ON meetings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON recordings FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON transcriptions FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON transcript_segments FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON summaries FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON action_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access" ON meeting_moms FOR ALL USING (true) WITH CHECK (true);

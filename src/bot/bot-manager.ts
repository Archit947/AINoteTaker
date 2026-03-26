// ============================================
// Bot Manager — Full Meeting Lifecycle Orchestrator
// ============================================

import { Browser, Page } from 'puppeteer';
import { joinMeeting, leaveMeeting, isMeetingEnded } from './meeting-joiner';
import { startRecording, stopRecording, RecorderInstance, cleanupLocalRecording } from './recorder';
import { transcribeFile } from '../ai/transcriber';
import { generateSummary } from '../ai/summarizer';
import { extractTasks } from '../ai/task-extractor';
import { generateMOM } from '../ai/mom-generator';
import { createMeeting, updateMeetingStatus, detectPlatform } from '../db/meetings';
import { uploadRecording } from '../db/storage';
import { saveTranscription, saveSummary, saveActionItems, saveMOM } from '../db/transcriptions';
import { Meeting, MeetingPlatform, BotStatus } from '../types';
import { env } from '../config/env';

// Track active bot sessions
const activeSessions: Map<string, BotSession> = new Map();

interface BotSession {
  meetingId: string;
  browser: Browser;
  page: Page;
  recorder?: RecorderInstance;
  platform: MeetingPlatform;
  status: BotStatus;
  monitorInterval?: NodeJS.Timeout;
}

/**
 * Send the bot to join a meeting, record, and process it
 */
export async function sendBotToMeeting(
  meetingUrl: string,
  title?: string,
  botName?: string
): Promise<{ meetingId: string; status: string }> {
  const platform = detectPlatform(meetingUrl);

  // 1. Create meeting record
  const meeting = await createMeeting({
    meeting_url: meetingUrl,
    title: title || 'Meeting Recording',
    bot_name: botName || env.botName,
    platform,
  });

  console.log(`\n${'='.repeat(60)}`);
  console.log(`🤖 AI Meeting Bot — Starting Session`);
  console.log(`   Meeting ID: ${meeting.id}`);
  console.log(`   Platform: ${platform}`);
  console.log(`   URL: ${meetingUrl}`);
  console.log(`${'='.repeat(60)}\n`);

  // 2. Update status to joining
  await updateMeetingStatus(meeting.id, 'joining');

  // 3. Join the meeting
  const joinResult = await joinMeeting(meetingUrl, platform, botName || env.botName);

  if (!joinResult.success || !joinResult.page || !joinResult.browser) {
    await updateMeetingStatus(meeting.id, 'failed', {
      error_message: joinResult.error || 'Failed to join meeting',
    } as any);
    throw new Error(`Failed to join meeting: ${joinResult.error}`);
  }

  // 4. Start recording
  await updateMeetingStatus(meeting.id, 'recording', {
    started_at: new Date().toISOString(),
  } as any);

  const recorder = await startRecording(joinResult.page, meeting.id);

  // 5. Store session
  const session: BotSession = {
    meetingId: meeting.id,
    browser: joinResult.browser,
    page: joinResult.page,
    recorder,
    platform,
    status: {
      meeting_id: meeting.id,
      status: 'recording',
      is_recording: true,
    },
  };

  activeSessions.set(meeting.id, session);

  // 6. Start monitoring for meeting end
  session.monitorInterval = setInterval(async () => {
    try {
      const ended = await isMeetingEnded(joinResult.page!, platform);
      if (ended) {
        console.log('🔔 Meeting ended detected — stopping bot');
        await stopBotSession(meeting.id);
      }
    } catch {
      // Page might be disconnected — meeting ended
      console.log('🔔 Page disconnected — stopping bot');
      await stopBotSession(meeting.id);
    }
  }, 10000); // Check every 10 seconds

  return {
    meetingId: meeting.id,
    status: 'recording',
  };
}

/**
 * Stop the bot, save recording, and trigger AI processing
 */
export async function stopBotSession(meetingId: string): Promise<void> {
  const session = activeSessions.get(meetingId);
  if (!session) {
    console.warn(`No active session for meeting ${meetingId}`);
    return;
  }

  // Clear monitoring interval
  if (session.monitorInterval) {
    clearInterval(session.monitorInterval);
  }

  try {
    // 1. Stop recording
    let recordingFilePath: string | undefined;
    let durationSeconds: number = 0;

    if (session.recorder) {
      const recResult = await stopRecording(session.recorder);
      recordingFilePath = recResult.filePath;
      durationSeconds = recResult.durationSeconds;
    }

    // 2. Leave meeting and close browser
    await leaveMeeting(session.page, session.browser, session.platform);

    // 3. Update meeting status
    await updateMeetingStatus(meetingId, 'processing', {
      ended_at: new Date().toISOString(),
      duration_seconds: durationSeconds,
    } as any);

    // 4. Upload recording to Supabase Storage
    if (recordingFilePath) {
      console.log('\n📤 Uploading recording to Supabase Storage...');

      const { recordingId, storageUrl } = await uploadRecording(
        meetingId,
        recordingFilePath,
        'video'
      );

      console.log(`   ✅ Upload complete: ${storageUrl}`);

      // 5. Run AI processing pipeline
      await runAIPipeline(meetingId, recordingId, recordingFilePath);

      // 6. Clean up local file
      cleanupLocalRecording(recordingFilePath);
    }

    // 7. Mark as complete
    await updateMeetingStatus(meetingId, 'completed');

    console.log(`\n${'='.repeat(60)}`);
    console.log(`✅ Meeting ${meetingId} — Processing Complete!`);
    console.log(`${'='.repeat(60)}\n`);
  } catch (error: any) {
    console.error(`❌ Error stopping bot session: ${error.message}`);
    await updateMeetingStatus(meetingId, 'failed', {
      error_message: error.message,
    } as any);
  } finally {
    activeSessions.delete(meetingId);
  }
}

/**
 * Run the full AI processing pipeline
 */
async function runAIPipeline(
  meetingId: string,
  recordingId: string,
  filePath: string
): Promise<void> {
  console.log('\n🧠 Running AI Processing Pipeline...\n');

  try {
    // Step 1: Transcribe
    await updateMeetingStatus(meetingId, 'transcribing');
    console.log('--- Step 1/4: Transcription ---');
    const startTime = Date.now();
    const transcription = await transcribeFile(filePath);
    const processingTime = Date.now() - startTime;

    await saveTranscription(meetingId, recordingId, transcription, processingTime);

    if (!transcription.full_text || transcription.full_text.trim().length === 0) {
      console.warn('⚠️ No speech detected in recording. Skipping AI analysis.');
      return;
    }

    // Step 2: Generate Summary
    await updateMeetingStatus(meetingId, 'summarizing');
    console.log('\n--- Step 2/4: Summary Generation ---');
    const summary = await generateSummary(transcription.full_text);
    await saveSummary(meetingId, summary, 'gemini-2.0-flash');

    // Step 3: Extract Tasks
    console.log('\n--- Step 3/4: Task Extraction ---');
    const tasks = await extractTasks(transcription.full_text);
    if (tasks.tasks.length > 0) {
      await saveActionItems(meetingId, tasks.tasks);
    }

    // Step 4: Generate MOM
    console.log('\n--- Step 4/4: MOM Generation ---');
    const meeting = await import('../db/meetings').then((m) =>
      m.getMeeting(meetingId)
    );
    const meetingTitle = meeting?.title || 'Meeting';
    const meetingDate = meeting?.started_at || new Date().toISOString();

    const mom = await generateMOM(
      transcription.full_text,
      summary,
      tasks,
      meetingTitle,
      meetingDate
    );
    await saveMOM(meetingId, mom, 'gemini-2.0-flash');

    console.log('\n🎉 AI Pipeline completed successfully!');
  } catch (error: any) {
    console.error(`❌ AI Pipeline error: ${error.message}`);
    throw error;
  }
}

/**
 * Get the status of an active bot session
 */
export function getBotStatus(meetingId: string): BotStatus | null {
  const session = activeSessions.get(meetingId);
  if (!session) return null;
  return session.status;
}

/**
 * Check if a session is active
 */
export function isSessionActive(meetingId: string): boolean {
  return activeSessions.has(meetingId);
}

/**
 * Get all active sessions
 */
export function getActiveSessions(): string[] {
  return Array.from(activeSessions.keys());
}

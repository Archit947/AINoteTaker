// ============================================
// Meeting Recorder — Screen + Audio Capture
// ============================================

import { Page } from 'puppeteer';
import { PuppeteerScreenRecorder } from 'puppeteer-screen-recorder';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env';

export interface RecorderInstance {
  recorder: PuppeteerScreenRecorder;
  outputPath: string;
  startTime: Date;
}

// Recording configuration
const RECORDER_CONFIG = {
  followNewTab: false,
  fps: 15,
  videoFrame: {
    width: 1920,
    height: 1080,
  },
  videoCrf: 18,
  videoCodec: 'libx264',
  videoPreset: 'ultrafast',
  videoBitrate: 1000,
  autopad: {
    color: '#35363e',
  },
  aspectRatio: '16:9',
};

/**
 * Start recording the meeting page
 */
export async function startRecording(
  page: Page,
  meetingId: string
): Promise<RecorderInstance> {
  // Ensure output directory exists
  const outputDir = path.resolve(env.recordingOutputDir);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(outputDir, `meeting-${meetingId}-${timestamp}.webm`);

  console.log(`🎬 Starting recording: ${outputPath}`);

  const recorder = new PuppeteerScreenRecorder(page, RECORDER_CONFIG);
  await recorder.start(outputPath);

  return {
    recorder,
    outputPath,
    startTime: new Date(),
  };
}

/**
 * Stop recording and return the output file path
 */
export async function stopRecording(
  instance: RecorderInstance
): Promise<{ filePath: string; durationSeconds: number }> {
  console.log('⏹️  Stopping recording...');

  await instance.recorder.stop();

  const endTime = new Date();
  const durationSeconds = Math.round(
    (endTime.getTime() - instance.startTime.getTime()) / 1000
  );

  console.log(
    `   ✅ Recording saved: ${instance.outputPath} (${durationSeconds}s)`
  );

  return {
    filePath: instance.outputPath,
    durationSeconds,
  };
}

/**
 * Clean up a local recording file after it's been uploaded
 */
export function cleanupLocalRecording(filePath: string): void {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`   🗑️  Cleaned up local file: ${filePath}`);
    }
  } catch (error) {
    console.error(`   Failed to cleanup: ${filePath}`, error);
  }
}

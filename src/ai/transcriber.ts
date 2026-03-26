// ============================================
// Transcriber — Deepgram Speech-to-Text
// ============================================

import { createClient, DeepgramClient } from '@deepgram/sdk';
import { env } from '../config/env';
import { TranscriptionResult } from '../types';
import fs from 'fs';

let deepgramClient: DeepgramClient | null = null;

function getDeepgram(): DeepgramClient {
  if (!deepgramClient) {
    if (!env.deepgramApiKey) {
      throw new Error('DEEPGRAM_API_KEY is required. Get one at https://deepgram.com');
    }
    deepgramClient = createClient(env.deepgramApiKey);
  }
  return deepgramClient;
}

/**
 * Transcribe an audio/video file using Deepgram
 * Supports: mp3, mp4, wav, webm, ogg, m4a
 */
export async function transcribeFile(filePath: string): Promise<TranscriptionResult> {
  console.log(`🎤 Transcribing file: ${filePath}`);
  const startTime = Date.now();

  const deepgram = getDeepgram();

  // Read the audio file
  const audioBuffer = fs.readFileSync(filePath);

  // Determine MIME type from extension
  const ext = filePath.split('.').pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    'mp3': 'audio/mpeg',
    'mp4': 'video/mp4',
    'wav': 'audio/wav',
    'webm': 'video/webm',
    'ogg': 'audio/ogg',
    'm4a': 'audio/mp4',
  };
  const mimetype = mimeTypes[ext || ''] || 'audio/wav';

  // Call Deepgram with speaker diarization
  const { result, error } = await deepgram.listen.prerecorded.transcribeFile(
    audioBuffer,
    {
      model: 'nova-2',
      language: 'en',
      smart_format: true,
      punctuate: true,
      diarize: true,            // Speaker diarization
      paragraphs: true,
      utterances: true,
      detect_language: true,
      mimetype,
    }
  );

  if (error) {
    throw new Error(`Deepgram transcription failed: ${error.message}`);
  }

  const processingTime = Date.now() - startTime;

  // Extract full transcript
  const channels = result.results?.channels || [];
  const alternatives = channels[0]?.alternatives || [];
  const fullText = alternatives[0]?.transcript || '';

  // Extract speaker-labeled segments from utterances
  const utterances = result.results?.utterances || [];
  const segments = utterances.map((utt: any) => ({
    speaker: `Speaker ${utt.speaker || 0}`,
    start_ms: Math.round((utt.start || 0) * 1000),
    end_ms: Math.round((utt.end || 0) * 1000),
    text: utt.transcript || '',
    confidence: utt.confidence || 0,
  }));

  // Detect language
  const detectedLang =
    result.results?.channels?.[0]?.detected_language || 'en';

  const duration =
    result.metadata?.duration ? Math.round(result.metadata.duration * 1000) : 0;

  console.log(
    `   ✅ Transcription complete (${processingTime}ms, ${segments.length} segments, ${fullText.length} chars)`
  );

  return {
    full_text: fullText,
    segments,
    language: detectedLang,
    duration_ms: duration,
  };
}

/**
 * Transcribe from a URL (e.g., Supabase Storage URL)
 */
export async function transcribeUrl(audioUrl: string): Promise<TranscriptionResult> {
  console.log(`🎤 Transcribing URL: ${audioUrl}`);
  const startTime = Date.now();

  const deepgram = getDeepgram();

  const { result, error } = await deepgram.listen.prerecorded.transcribeUrl(
    { url: audioUrl },
    {
      model: 'nova-2',
      language: 'en',
      smart_format: true,
      punctuate: true,
      diarize: true,
      paragraphs: true,
      utterances: true,
      detect_language: true,
    }
  );

  if (error) {
    throw new Error(`Deepgram URL transcription failed: ${error.message}`);
  }

  const processingTime = Date.now() - startTime;
  const channels = result.results?.channels || [];
  const alternatives = channels[0]?.alternatives || [];
  const fullText = alternatives[0]?.transcript || '';

  const utterances = result.results?.utterances || [];
  const segments = utterances.map((utt: any) => ({
    speaker: `Speaker ${utt.speaker || 0}`,
    start_ms: Math.round((utt.start || 0) * 1000),
    end_ms: Math.round((utt.end || 0) * 1000),
    text: utt.transcript || '',
    confidence: utt.confidence || 0,
  }));

  const detectedLang =
    result.results?.channels?.[0]?.detected_language || 'en';
  const duration =
    result.metadata?.duration ? Math.round(result.metadata.duration * 1000) : 0;

  console.log(
    `   ✅ URL transcription complete (${processingTime}ms, ${segments.length} segments)`
  );

  return {
    full_text: fullText,
    segments,
    language: detectedLang,
    duration_ms: duration,
  };
}

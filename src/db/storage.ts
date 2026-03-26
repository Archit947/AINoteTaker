// ============================================
// Database Operations — Storage (File Upload)
// ============================================

import { getSupabaseAdmin } from '../config/supabase';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';

const BUCKET_NAME = 'meeting-recordings';

/**
 * Upload a recording file to Supabase Storage and create a recording record
 */
export async function uploadRecording(
  meetingId: string,
  localFilePath: string,
  fileType: 'audio' | 'video' = 'video'
): Promise<{ recordingId: string; storageUrl: string }> {
  const supabase = getSupabaseAdmin();
  const recordingId = uuidv4();

  // Read the file
  const fileBuffer = fs.readFileSync(localFilePath);
  const fileName = path.basename(localFilePath);
  const ext = path.extname(localFilePath).toLowerCase();

  // Determine MIME type
  const mimeTypes: Record<string, string> = {
    '.webm': 'video/webm',
    '.mp4': 'video/mp4',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
  };
  const mimeType = mimeTypes[ext] || 'application/octet-stream';

  // Upload to Supabase Storage
  const storagePath = `${meetingId}/${fileName}`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, fileBuffer, {
      contentType: mimeType,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Failed to upload recording: ${uploadError.message}`);
  }

  // Get public URL
  const { data: urlData } = supabase.storage
    .from(BUCKET_NAME)
    .getPublicUrl(storagePath);

  const storageUrl = urlData.publicUrl;

  // Create recording record in database
  const { error: dbError } = await supabase.from('recordings').insert({
    id: recordingId,
    meeting_id: meetingId,
    file_path: storagePath,
    file_name: fileName,
    file_type: fileType,
    mime_type: mimeType,
    file_size: fileBuffer.length,
    storage_url: storageUrl,
  });

  if (dbError) {
    throw new Error(`Failed to create recording record: ${dbError.message}`);
  }

  return { recordingId, storageUrl };
}

/**
 * Download a recording file from Supabase Storage
 */
export async function downloadRecording(
  filePath: string,
  downloadPath: string
): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .download(filePath);

  if (error) throw new Error(`Failed to download recording: ${error.message}`);

  const buffer = Buffer.from(await data.arrayBuffer());
  fs.writeFileSync(downloadPath, buffer);

  return downloadPath;
}

/**
 * Get a signed URL for a recording (private bucket)
 */
export async function getRecordingSignedUrl(
  filePath: string,
  expiresInSeconds: number = 3600
): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(filePath, expiresInSeconds);

  if (error) throw new Error(`Failed to create signed URL: ${error.message}`);
  return data.signedUrl;
}

/**
 * Delete a recording from storage and database
 */
export async function deleteRecording(recordingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();

  // Get the file path first
  const { data: recording } = await supabase
    .from('recordings')
    .select('file_path')
    .eq('id', recordingId)
    .single();

  if (recording?.file_path) {
    await supabase.storage
      .from(BUCKET_NAME)
      .remove([recording.file_path]);
  }

  await supabase.from('recordings').delete().eq('id', recordingId);
}

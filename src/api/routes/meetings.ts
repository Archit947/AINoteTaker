// ============================================
// API Routes — Meetings CRUD
// ============================================

import { Router, Request, Response } from 'express';
import {
  listMeetings,
  getMeetingFull,
  deleteMeeting,
} from '../../db/meetings';
import { getRecordingSignedUrl } from '../../db/storage';

const router = Router();

/**
 * GET /api/meetings — List all meetings
 */
router.get('/', async (_req: Request, res: Response): Promise<void> => {
  try {
    const meetings = await listMeetings();
    res.json({
      success: true,
      count: meetings.length,
      meetings,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/meetings/:id — Get meeting details with all data
 */
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    const data = await getMeetingFull(id);

    if (!data) {
      res.status(404).json({
        success: false,
        error: 'Meeting not found',
      });
      return;
    }

    // Generate signed URLs for recordings
    if (data.recordings && data.recordings.length > 0) {
      for (const rec of data.recordings) {
        if (rec.file_path) {
          try {
            rec.storage_url = await getRecordingSignedUrl(rec.file_path);
          } catch { /* signed URL generation failed */ }
        }
      }
    }

    res.json({
      success: true,
      ...data,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * DELETE /api/meetings/:id — Delete a meeting
 */
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id as string;
    await deleteMeeting(id);
    res.json({
      success: true,
      message: 'Meeting deleted successfully',
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

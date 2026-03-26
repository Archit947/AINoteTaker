// ============================================
// API Routes — Bot Control
// ============================================

import { Router, Request, Response } from 'express';
import {
  sendBotToMeeting,
  stopBotSession,
  getBotStatus,
  getActiveSessions,
} from '../../bot/bot-manager';

const router = Router();

/**
 * POST /api/bot/join — Send bot to join a meeting
 * Body: { meeting_url, title?, bot_name? }
 */
router.post('/join', async (req: Request, res: Response): Promise<void> => {
  try {
    const { meeting_url, title, bot_name } = req.body;

    if (!meeting_url) {
      res.status(400).json({
        error: 'meeting_url is required',
      });
      return;
    }

    console.log(`\n📨 Received join request: ${meeting_url}`);

    const result = await sendBotToMeeting(meeting_url, title, bot_name);

    res.json({
      success: true,
      meeting_id: result.meetingId,
      status: result.status,
      message: 'Bot is joining the meeting and will start recording',
    });
  } catch (error: any) {
    console.error('Join error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * POST /api/bot/leave/:meetingId — Make bot leave a meeting
 */
router.post('/leave/:meetingId', async (req: Request, res: Response): Promise<void> => {
  try {
    const meetingId = req.params.meetingId as string;

    console.log(`\n📨 Received leave request for: ${meetingId}`);

    await stopBotSession(meetingId);

    res.json({
      success: true,
      message: 'Bot is leaving the meeting. Recording will be processed.',
    });
  } catch (error: any) {
    console.error('Leave error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/**
 * GET /api/bot/status/:meetingId — Get bot status for a meeting
 */
router.get('/status/:meetingId', async (req: Request, res: Response): Promise<void> => {
  try {
    const meetingId = req.params.meetingId as string;
    const status = getBotStatus(meetingId);

    if (!status) {
      res.json({
        meeting_id: meetingId,
        status: 'inactive',
        is_recording: false,
        message: 'No active bot session for this meeting',
      });
      return;
    }

    res.json(status);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/bot/active — List all active bot sessions
 */
router.get('/active', async (_req: Request, res: Response): Promise<void> => {
  const sessions = getActiveSessions();
  res.json({
    active_sessions: sessions.length,
    meeting_ids: sessions,
  });
});

export default router;

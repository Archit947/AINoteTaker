// ============================================
// Zoom Platform — Selectors & Join Flow
// ============================================

export const ZOOM_SELECTORS = {
  // Join page
  nameInput: '#inputname',
  joinButton: '#joinBtn',
  passwordInput: '#inputpasscode',

  // In-meeting
  muteButton: '[aria-label="Mute"], [aria-label="mute my microphone"]',
  videoOffButton: '[aria-label="Stop Video"], [aria-label="stop my video"]',
  leaveButton: '[aria-label="Leave"], .footer__leave-btn',
  leaveConfirm: '.leave-meeting-options__btn, .zm-btn--primary',
  chatPanel: '#chat-panel',

  // Waiting room / errors
  waitingRoomText: '.waiting-room',
  errorText: '.error-message, .meeting-error',

  // Meeting end detection
  meetingEndedText: 'This meeting has been ended',
  hostEndedText: 'The host has ended this meeting',
};

/**
 * Convert a Zoom invite link to web client URL
 * https://zoom.us/j/12345678?pwd=abc → https://zoom.us/wc/join/12345678?pwd=abc
 */
export function convertToWebClientUrl(url: string): string {
  // Handle various Zoom URL formats
  const patterns = [
    /https?:\/\/[\w.]*zoom\.us\/j\/(\d+)(\?.*)?/,
    /https?:\/\/[\w.]*zoom\.us\/meeting\/(\d+)(\?.*)?/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) {
      const meetingId = match[1];
      const params = match[2] || '';
      return `https://zoom.us/wc/join/${meetingId}${params}`;
    }
  }

  // If already a web client URL or unrecognized format, return as-is
  return url;
}

/**
 * Extract meeting ID and password from Zoom URL
 */
export function parseZoomUrl(url: string): { meetingId: string; password?: string } {
  const meetingIdMatch = url.match(/\/(\d{9,11})/);
  const passwordMatch = url.match(/[?&]pwd=([^&]+)/);

  return {
    meetingId: meetingIdMatch?.[1] || '',
    password: passwordMatch?.[1],
  };
}

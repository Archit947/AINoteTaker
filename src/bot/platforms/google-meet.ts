// ============================================
// Google Meet Platform — Selectors & Join Flow
// ============================================

export const GOOGLE_MEET_SELECTORS = {
  // Pre-join screen
  nameInput: 'input[aria-label="Your name"]',
  askToJoinButton: '[data-mdc-dialog-action="join"], button[jsname="Qx7uuf"]',
  joinNowButton: 'button[jsname="Qx7uuf"]',
  gotItButton: 'button[jsname="VwfPBd"]',

  // Dismiss popups
  dismissButton: '[aria-label="Dismiss"], [aria-label="Close"]',
  closeButton: 'button[aria-label="Close"]',

  // In-meeting controls
  muteButton: '[aria-label*="microphone"], [data-tooltip*="microphone"]',
  videoOffButton: '[aria-label*="camera"], [data-tooltip*="camera"]',
  leaveButton: '[aria-label="Leave call"], button[jsname="CQylAd"]',

  // Captions
  captionsButton: '[aria-label*="captions"], [data-tooltip*="captions"]',

  // Chat
  chatButton: '[aria-label*="chat"], [data-tooltip*="chat"]',

  // Meeting end detection
  meetingEndedContainer: '[data-call-ended]',
  returnToHomeButton: 'a[href*="meet.google.com"]',

  // People panel
  peopleButton: '[aria-label*="people"], [data-tooltip*="people"]',
};

/**
 * Validate Google Meet URL format
 */
export function isValidGoogleMeetUrl(url: string): boolean {
  return /^https?:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(url);
}

/**
 * Extract meeting code from Google Meet URL
 */
export function parseMeetUrl(url: string): string {
  const match = url.match(/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})/);
  return match?.[1] || '';
}

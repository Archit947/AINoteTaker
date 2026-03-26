// ============================================
// Environment Configuration
// ============================================

import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  // Supabase
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',

  // Deepgram
  deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',

  // Gemini
  geminiApiKey: process.env.GEMINI_API_KEY || '',

  // Server
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',

  // Bot
  botName: process.env.BOT_NAME || 'AI Meeting Bot',
  botEmail: process.env.BOT_EMAIL || '',
  botPassword: process.env.BOT_PASSWORD || '',

  // Recording
  recordingOutputDir: process.env.RECORDING_OUTPUT_DIR || './recordings',
};

// Validate required environment variables
export function validateEnv(): void {
  const required = [
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'DEEPGRAM_API_KEY',
    'GEMINI_API_KEY',
  ];

  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.warn(
      `⚠️  Missing environment variables: ${missing.join(', ')}\n` +
      `   Copy .env.example to .env and fill in your values.`
    );
  }
}

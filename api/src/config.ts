import 'dotenv/config';

const isProduction = process.env.NODE_ENV === 'production';
const isTest = process.env.NODE_ENV === 'test' || !!process.env.VITEST;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting ${name}. See api/.env.example.`);
  return value;
}

const jwtSecret = required('JWT_SECRET');
if (isProduction && jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');

export const config = {
  isProduction,
  isTest,
  databaseUrl: required('DATABASE_URL'),
  jwtSecret,
  port: Number(process.env.PORT ?? 4000),
  webUrl: (process.env.WEB_URL ?? 'http://localhost:3000').replace(/\/+$/, ''),
  emailDomain: (process.env.ALLOWED_EMAIL_DOMAIN ?? 'student.upm.edu.my').toLowerCase(),
  mail: {
    fromName: process.env.MAIL_FROM_NAME || 'PutraMarketplace',
    fromEmail: process.env.MAIL_FROM_EMAIL || process.env.SMTP_USER || '',
    brevoKey: process.env.BREVO_API_KEY || '',
    smtpHost: process.env.SMTP_HOST || '',
    smtpPort: Number(process.env.SMTP_PORT || 587),
    smtpUser: process.env.SMTP_USER || '',
    smtpPass: process.env.SMTP_PASS || '',
  },
  cloudinaryUrl: process.env.CLOUDINARY_URL || '',
  ai: {
    key: process.env.OPENAI_API_KEY || '',
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    model: process.env.OPENAI_MODEL || 'gpt-6-luna',
    dailyLimit: Number(process.env.AI_DAILY_LIMIT || 20),
  },
};

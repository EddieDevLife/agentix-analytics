import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN || '',
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  profilesSampleRate: 1.0,
  environment: process.env.NODE_ENV || 'development',
  enabled: !!process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Ignore health check and noise routes
  ignoreErrors: [
    /NEXT_NOT_FOUND/,
    /NEXT_REDIRECT/,
    /window is not defined/,
  ],

  denyUrls: [
    /extensions\//i,
    /^chrome:\/\//i,
  ],
});

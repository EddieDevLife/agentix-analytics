import { wrapMiddlewareWithSentry } from '@sentry/nextjs';
import { NextResponse } from 'next/server';

async function originalMiddleware() {
  return NextResponse.next();
}

export default wrapMiddlewareWithSentry(originalMiddleware);

export const config = {
  matcher: ['/((?!_next|.*\\..*).*)'],
};

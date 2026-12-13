import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

// The older complaint and social pages need the legacy backend and paid services, so they are off.
const isDisabled = createRouteMatcher([
  '/create-post(.*)', '/dashboard(.*)', '/post/(.*)',
  '/api/(closeIssue|decompose|generate-image|generate-text|getPosts|postbyid|save)(.*)',
]);

export default clerkMiddleware((_auth, req) => {
  if (isDisabled(req)) return new NextResponse('Not found', { status: 404 });
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|glb)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
};

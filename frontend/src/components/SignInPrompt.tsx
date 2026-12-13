"use client";
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';

export default function SignInPrompt() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded || isSignedIn) return null;
  return (
    <p className="rounded border p-3">
      <Link className="font-semibold underline" href="/sign-in">Sign in</Link> or{' '}
      <Link className="font-semibold underline" href="/sign-up">create a free account</Link> to use this.
    </p>
  );
}

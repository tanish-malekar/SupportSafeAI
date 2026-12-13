import { SignIn } from '@clerk/nextjs';

export default function Page() {
  return <div className="flex justify-center p-4 py-10"><SignIn signUpUrl="/sign-up" fallbackRedirectUrl="/" /></div>;
}

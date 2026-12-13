import { SignUp } from '@clerk/nextjs';

export default function Page() {
  return <div className="flex justify-center p-4 py-10"><SignUp signInUrl="/sign-in" fallbackRedirectUrl="/" /></div>;
}

'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SignedIn, SignedOut } from '@clerk/nextjs';
import { ModeToggle } from './ModeToggle';
import SignOut from './SignOut';
import { Button } from './ui/button';

const LINKS = [
  { href: '/', label: 'Home' },
  { href: '/lawbot', label: 'Law Bot' },
  { href: '/therapybot', label: 'Companion' },
];

function Navbar() {
  const pathname = usePathname();
  return (
    <nav className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b p-3 shadow-sm sm:p-4">
      <Link href="/" className="text-xl font-bold tracking-wide sm:text-2xl">
        Support<span className="text-blue-700 dark:text-blue-400">Safe</span>
      </Link>
      <div className="order-last flex w-full justify-center gap-6 font-medium sm:order-none sm:w-auto sm:gap-10">
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href}
            className={pathname === href ? 'font-semibold text-blue-700 dark:text-blue-400' : 'hover:text-blue-700'}>
            {label}
          </Link>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <ModeToggle />
        <SignedOut><Button asChild variant="outline"><Link href="/sign-in">Sign in</Link></Button></SignedOut>
        <SignedIn><SignOut /></SignedIn>
      </div>
    </nav>
  );
}

export default Navbar;

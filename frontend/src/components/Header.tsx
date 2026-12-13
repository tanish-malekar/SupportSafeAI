import Image from 'next/image';
import Link from 'next/link';
import banner from '../assets/banner.png';

function Header() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-8 p-4 py-10 md:flex-row md:gap-16">
      <div className="flex flex-col gap-5">
        <h1 className="text-3xl font-extrabold md:text-[40px]">
          Legal information and someone to talk to, from{' '}
          <span className="text-blue-700 dark:text-blue-400">SupportSafe</span>
        </h1>
        <p className="text-lg leading-relaxed opacity-80">
          Ask questions about Indian law on domestic violence, dowry, harassment and maternity rights, and see the
          exact sections behind each answer. Or talk things through with an AI companion.
        </p>
        <div className="flex flex-wrap gap-4">
          <Link href="/lawbot" className="rounded-lg bg-blue-700 px-6 py-3 text-lg font-semibold text-white shadow-md">
            Ask a legal question
          </Link>
          <Link href="/therapybot" className="rounded-lg border border-blue-700 px-6 py-3 text-lg font-semibold text-blue-700 dark:text-blue-400">
            Talk to the companion
          </Link>
        </div>
      </div>
      <Image src={banner} width={500} height={500} alt="" priority className="h-auto w-64 -scale-x-100 md:w-[420px]" />
    </div>
  );
}

export default Header;

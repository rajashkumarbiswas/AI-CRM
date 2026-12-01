import Link from "next/link";
import { Bell, Menu, Search, Settings } from "lucide-react";

export default function Topbar({ onMenuClick }) {
  return (
    <header className="sticky top-0 z-50 flex h-14 items-center gap-3 bg-brand-700 px-4 text-white shadow-md">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation"
        className="rounded-md p-2 hover:bg-white/10 lg:hidden"
      >
        <Menu size={20} />
      </button>

      <Link href="/dashboard" className="flex items-center gap-2 lg:w-52">
        <span className="grid h-8 w-8 place-items-center rounded-md bg-brand-400 text-sm font-bold">
          C
        </span>
        <span className="text-lg font-semibold tracking-wide">CRM</span>
      </Link>

      <div className="relative ml-2 hidden max-w-md flex-1 md:block">
        <Search
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/60"
        />
        <input
          type="search"
          placeholder="Search customers, leads, deals..."
          aria-label="Search"
          className="h-9 w-full rounded-md bg-white/10 pl-9 pr-3 text-sm text-white placeholder:text-white/60 focus:bg-white/20 focus:outline-none"
        />
      </div>

      <div className="ml-auto flex items-center gap-1">
        <Link
          href="/notifications"
          aria-label="Notifications"
          className="relative rounded-md p-2 hover:bg-white/10"
        >
          <Bell size={18} />
          <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-stage-lost" />
        </Link>
        <Link
          href="/settings"
          aria-label="Settings"
          className="rounded-md p-2 hover:bg-white/10"
        >
          <Settings size={18} />
        </Link>
        <button
          type="button"
          aria-label="Account menu"
          className="ml-2 grid h-8 w-8 place-items-center rounded-full bg-brand-400 text-xs font-semibold"
        >
          AK
        </button>
      </div>
    </header>
  );
}
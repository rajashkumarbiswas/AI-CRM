"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { NAV_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

export default function Sidebar({ open, onClose }) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        "thin-scroll fixed bottom-0 left-0 top-14 z-40 w-60 overflow-y-auto bg-sidebar transition-transform duration-200",
        "lg:sticky lg:bottom-auto lg:h-[calc(100vh-3.5rem)] lg:shrink-0 lg:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full"
      )}
    >
      <div className="flex items-center justify-end p-2 lg:hidden">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="rounded-md p-2 text-sidebar-text hover:bg-sidebar-hover"
        >
          <X size={18} />
        </button>
      </div>

      <nav aria-label="Main" className="flex flex-col gap-1 p-3">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onClose}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-active text-white"
                  : "text-sidebar-text hover:bg-sidebar-hover hover:text-white"
              )}
            >
              <Icon size={18} className={active ? "text-brand-400" : ""} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
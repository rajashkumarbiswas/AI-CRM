"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { DIRECTION_WORD, commKind, formatDateTime } from "@/lib/comms";
import { cn } from "@/lib/utils";

export default function Timeline({ items, onDelete, showCustomer }) {
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-500">No communications yet.</p>;
  }
  return (
    <ol className="relative ml-3 space-y-5 border-l border-slate-200 pl-6">
      {items.map((item) => {
        const kind = commKind(item.kind);
        const Icon = kind.icon;
        return (
          <li key={item.id} className="relative">
            <span
              className={cn(
                "absolute -left-[38px] flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white",
                kind.classes
              )}
            >
              <Icon size={14} />
            </span>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">
                  {kind.label}
                  <span className="ml-1.5 text-xs font-normal text-slate-500">
                    ({DIRECTION_WORD[item.direction] || item.direction})
                  </span>
                  {item.subject ? <span className="font-medium"> · {item.subject}</span> : null}
                </p>
                {item.body ? (
                  <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600">{item.body}</p>
                ) : null}
                <p className="mt-1 text-xs text-slate-400">
                  {formatDateTime(item.occurred_at)}
                  {item.created_by ? ` · by ${item.created_by}` : ""}
                  {showCustomer && item.customer ? (
                    <>
                      {" · "}
                      <Link href={`/customers/${item.customer.id}`} className="text-brand-500 hover:underline">
                        {item.customer.name}
                      </Link>
                    </>
                  ) : null}
                </p>
              </div>
              {onDelete ? (
                <button
                  type="button"
                  onClick={() => onDelete(item)}
                  className="rounded p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-600"
                  aria-label="Delete"
                >
                  <Trash2 size={15} />
                </button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
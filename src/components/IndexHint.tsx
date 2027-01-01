"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Row = { value: string; meaning: string };

type Props = {
  label: string;
  title: string;
  rows: readonly Row[];
  note?: string;
};

const HINT_WIDTH = 240;
const HINT_HEIGHT = 250;

export default function IndexHint({ label, title, rows, note }: Props) {
  const hintId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);

  const clearClose = () => {
    if (closeTimer.current != null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const place = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - HINT_WIDTH - 8,
    );
    const below = rect.bottom + 6;
    const top =
      below + HINT_HEIGHT > window.innerHeight - 8
        ? Math.max(8, rect.top - HINT_HEIGHT - 6)
        : below;
    setBox({ top, left });
  };

  const show = () => {
    clearClose();
    place();
    setOpen(true);
  };

  const hideSoon = () => {
    clearClose();
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  useEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => () => clearClose(), []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="cursor-help border-b border-dotted border-slate-400 font-semibold text-slate-400"
        aria-describedby={open ? hintId : undefined}
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={hideSoon}
        onFocus={show}
        onBlur={hideSoon}
        onClick={show}
      >
        {label}
      </button>
      {open &&
        box &&
        createPortal(
          <span
            id={hintId}
            role="tooltip"
            className="fixed z-[1400] w-60 rounded-lg border border-slate-700 bg-slate-950 p-2 text-left shadow-xl"
            style={{ top: box.top, left: box.left }}
            onMouseEnter={show}
            onMouseLeave={hideSoon}
          >
            <span className="block text-[10px] font-bold uppercase tracking-wide text-sky-300">
              {title}
            </span>
            {note && (
              <span className="mt-1 block text-[10px] font-normal leading-snug text-slate-400">
                {note}
              </span>
            )}
            <span className="mt-1.5 block">
              {rows.map((row) => (
                <span
                  key={row.value}
                  className="grid grid-cols-[5.5rem_1fr] gap-1 border-t border-slate-800 py-0.5 text-[10px] font-normal leading-snug"
                >
                  <span className="font-semibold text-slate-200">{row.value}</span>
                  <span className="text-slate-400">{row.meaning}</span>
                </span>
              ))}
            </span>
          </span>,
          document.body,
        )}
    </>
  );
}

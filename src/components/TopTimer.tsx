'use client';

import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { storyClock } from './SceneManager';

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Isolated top animation loop timer pill synced to SceneManager's live `storyClock`.
 * Never triggers re-renders on SceneManager or ChristmasExperience; updates only on second ticks.
 */
export function TopTimer() {
  const [display, setDisplay] = useState<{ cur: number; total: number } | null>(null);

  useEffect(() => {
    const sync = () => {
      const cur = Math.floor(storyClock.elapsed);
      const total = Math.max(1, Math.round(storyClock.total));
      setDisplay((prev) =>
        prev && prev.cur === cur && prev.total === total ? prev : { cur, total }
      );
    };
    sync();
    const id = window.setInterval(sync, 200);
    return () => window.clearInterval(id);
  }, []);

  if (!display) return null;

  const pct = Math.max(0, Math.min(100, (display.cur / display.total) * 100));

  return (
    <div
      className="glass-pill pointer-events-auto relative flex items-center gap-2 overflow-hidden rounded-full px-3.5 py-1.5 text-[11px] tracking-[0.12em] text-[#E8F5FF]"
      aria-label={`Animation time ${formatMMSS(display.cur)} of ${formatMMSS(display.total)}`}
    >
      <Timer className="h-3 w-3 shrink-0 text-[#7DD3FC]" />
      <span className="font-mono text-[11px] sm:text-xs font-medium tabular-nums text-[#F5FAFF]">
        {formatMMSS(display.cur)}
        <span className="mx-1 text-[#BAE6FD]/55">/</span>
        <span className="text-[#BAE6FD]/85">{formatMMSS(display.total)}</span>
      </span>
      <span
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] bg-[#BAE6FD]/15"
        aria-hidden="true"
      >
        <span
          className="block h-full bg-gradient-to-r from-[#7DD3FC] to-[#F5FAFF] transition-[width] duration-200 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </span>
    </div>
  );
}

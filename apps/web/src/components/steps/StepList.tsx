'use client';

import { useMemo, useState } from 'react';
import { parseDiff } from '@repo/diff';
import { MovedCodeProvider } from '@/src/components/diff/MovedCode';
import StepItem from '@/src/components/steps/StepItem';
import type { ReviewStep } from '@/src/types/api';

type StepListProps = {
  steps: ReviewStep[];
  diff: string;
  // Where "viewed" ticks are remembered in this browser; changes when steps are regenerated
  storageKey: string;
};

function readViewed(storageKey: string): Set<number> {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as unknown;
    return new Set(Array.isArray(saved) ? saved.filter((item): item is number => typeof item === 'number') : []);
  } catch {
    return new Set();
  }
}

// The ordered steps, a progress count, and which step is open
export default function StepList({ steps, diff, storageKey }: StepListProps) {
  const allFiles = useMemo(() => parseDiff(diff), [diff]);
  const [openStep, setOpenStep] = useState<number | null>(steps[0]?.order ?? null);
  const [viewed, setViewed] = useState<Set<number>>(() => readViewed(storageKey));

  function toggleViewed(order: number) {
    const next = new Set(viewed);
    const nowViewed = !next.has(order);
    if (nowViewed) next.add(order);
    else next.delete(order);

    setViewed(next);
    localStorage.setItem(storageKey, JSON.stringify([...next]));

    // Marking a step viewed moves you on to the next one you haven't read
    if (nowViewed && openStep === order) {
      const nextStep = steps.find((step) => step.order > order && !next.has(step.order));
      setOpenStep(nextStep?.order ?? null);
    }
  }

  return (
    <>
      <div className='px-4 pt-3'>
        <div className='flex items-center justify-between text-xs text-zinc-500 tabular-nums'>
          <span>
            {viewed.size} of {steps.length} viewed
          </span>
        </div>
        <div className='mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.06]'>
          <div
            className='h-full rounded-full bg-emerald-500 transition-[width] duration-300'
            style={{ width: `${steps.length ? (viewed.size / steps.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      {/* Moves are found across the whole PR, so a step showing one side still knows where the other went */}
      <MovedCodeProvider files={allFiles}>
        <ol className='mt-2 divide-y divide-white/[0.04]'>
          {steps.map((step) => (
            <StepItem
              key={step.order}
              step={step}
              allFiles={allFiles}
              open={openStep === step.order}
              viewed={viewed.has(step.order)}
              onToggleOpen={() => setOpenStep(openStep === step.order ? null : step.order)}
              onToggleViewed={() => toggleViewed(step.order)}
            />
          ))}
        </ol>
      </MovedCodeProvider>
    </>
  );
}

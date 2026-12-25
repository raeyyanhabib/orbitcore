// src/components/ui/DashboardSkeleton.jsx
// Perceived-speed skeleton matching the exact 2-column Today layout.
// Rendered immediately while bootstrap IPC resolves (no artificial delay).

import React from 'react';

export default function DashboardSkeleton() {
  return (
    <div className="w-full h-full pb-8" aria-busy="true" aria-label="Loading Today workspace">
      {/* Header skeleton */}
      <div className="mb-6 mt-2 space-y-2">
        <div className="flex items-center gap-3">
          <div className="w-1 h-7 rounded-full bg-primary/40" />
          <div className="h-8 w-28 rounded-lg bg-surface-container-high skeleton-shimmer" />
        </div>
        <div className="h-4 w-56 ml-4 rounded bg-surface-container-high/80 skeleton-shimmer" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-gutter auto-rows-max max-w-7xl">
        {/* Left Column */}
        <div className="lg:col-span-2 flex flex-col gap-gutter">
          {/* Quick capture skeleton */}
          <div className="surface-glass rounded-2xl p-4 h-[76px] flex items-center justify-between gap-3">
            <div className="h-5 w-48 rounded bg-surface-container-high skeleton-shimmer" />
            <div className="h-7 w-16 rounded-md bg-surface-container-high skeleton-shimmer" />
          </div>

          {/* Active Tasks panel skeleton */}
          <div className="surface-glass rounded-2xl overflow-hidden">
            <div className="px-5 py-4 bg-surface-container-high/60 flex items-center justify-between">
              <div className="h-5 w-36 rounded bg-surface-container-highest skeleton-shimmer" />
              <div className="h-5 w-8 rounded-full bg-primary/25 skeleton-shimmer" />
            </div>
            <div className="p-5 space-y-3">
              <div className="flex gap-2.5">
                <div className="h-11 w-28 rounded-lg bg-surface-container-high skeleton-shimmer" />
                <div className="h-11 flex-1 rounded-lg bg-surface-container-high skeleton-shimmer" />
                <div className="h-11 w-32 rounded-lg bg-surface-container-high skeleton-shimmer" />
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-[68px] rounded-xl bg-surface/80 border border-outline-variant/40 px-3 flex items-center justify-between gap-3 skeleton-shimmer"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-6 h-6 rounded bg-surface-container-high shrink-0" />
                    <div className="w-12 h-5 rounded bg-surface-container-high shrink-0" />
                    <div className="space-y-1.5 flex-1">
                      <div className="h-3.5 w-3/5 rounded bg-surface-container-high" />
                      <div className="h-3 w-2/5 rounded bg-surface-container-high/70" />
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <div className="w-11 h-11 rounded-lg bg-surface-container-high" />
                    <div className="w-20 h-11 rounded-lg bg-primary/25" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-gutter">
          <div className="surface-glass rounded-2xl p-5 space-y-4">
            <div className="h-5 w-32 rounded bg-surface-container-high skeleton-shimmer" />
            <div className="space-y-2.5">
              <div className="h-10 rounded-lg bg-surface-container-high/70 skeleton-shimmer" />
              <div className="h-10 rounded-lg bg-surface-container-high/70 skeleton-shimmer" />
              <div className="h-10 rounded-lg bg-surface-container-high/70 skeleton-shimmer" />
            </div>
            <div className="h-11 rounded-xl bg-surface-container-high skeleton-shimmer" />
          </div>

          <div className="surface-glass rounded-2xl p-5 space-y-3">
            <div className="h-5 w-32 rounded bg-surface-container-high skeleton-shimmer" />
            <div className="h-12 rounded-lg bg-surface-container-high/60 skeleton-shimmer" />
            <div className="h-12 rounded-lg bg-surface-container-high/60 skeleton-shimmer" />
          </div>
        </div>
      </div>
    </div>
  );
}

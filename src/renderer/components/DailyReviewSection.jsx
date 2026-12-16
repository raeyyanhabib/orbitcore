import React, { useState, useEffect } from 'react';
import CollapsiblePanel from './CollapsiblePanel';

function getTodayKey() {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

export default function DailyReviewSection({ triggerToast }) {
  const todayKey = getTodayKey();
  const storageKey = `orbit_daily_review_${todayKey}`;

  const [review, setReview] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore parse errors
    }
    return {
      scannedDeadlines: false,
      confirmedTomorrow: false,
      outcomes: ['', '', ''],
      completed: false,
    };
  });

  const [streak, setStreak] = useState(() => {
    const val = parseInt(localStorage.getItem('orbit_review_streak') || '0', 10);
    return Number.isNaN(val) ? 0 : val;
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(review));
    } catch {
      // ignore storage errors
    }
  }, [review, storageKey]);

  const updateOutcome = (idx, value) => {
    setReview((prev) => {
      const nextOutcomes = [...prev.outcomes];
      nextOutcomes[idx] = value;
      return { ...prev, outcomes: nextOutcomes };
    });
  };

  const handleCompleteReview = () => {
    if (review.completed) return;
    const lastCompletedDate = localStorage.getItem('orbit_review_last_date');
    const nextStreak = lastCompletedDate === todayKey ? streak : streak + 1;
    localStorage.setItem('orbit_review_streak', String(nextStreak));
    localStorage.setItem('orbit_review_last_date', todayKey);
    setStreak(nextStreak);
    setReview((prev) => ({ ...prev, completed: true }));
    if (triggerToast) {
      triggerToast('success', `Daily review saved (${nextStreak}-day streak).`);
    }
  };

  const badgeText = streak > 0 ? `${streak}d streak` : null;

  return (
    <CollapsiblePanel title="Daily Review" icon="fact_check" defaultOpen={false} badge={badgeText}>
      <div className="space-y-4">
        <div className="space-y-2">
          <label className="flex items-center gap-2.5 text-xs text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={review.scannedDeadlines}
              onChange={(e) => setReview((prev) => ({ ...prev, scannedDeadlines: e.target.checked }))}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span>Scan due and overdue tasks</span>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={review.confirmedTomorrow}
              onChange={(e) => setReview((prev) => ({ ...prev, confirmedTomorrow: e.target.checked }))}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span>Confirm tomorrow&apos;s priority tasks</span>
          </label>
        </div>

        <div className="space-y-2 pt-2 border-t border-outline-variant/40">
          <p className="text-xs font-bold text-on-surface">Top 3 Outcomes Today</p>
          {[0, 1, 2].map((idx) => (
            <div key={idx}>
              <label htmlFor={`daily-outcome-${idx + 1}`} className="sr-only">
                Outcome {idx + 1}
              </label>
              <input
                id={`daily-outcome-${idx + 1}`}
                type="text"
                value={review.outcomes[idx] || ''}
                onChange={(e) => updateOutcome(idx, e.target.value)}
                placeholder={`Outcome ${idx + 1} (e.g., Finish lab report)`}
                className="input-premium text-xs"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCompleteReview}
          disabled={review.completed}
          className="btn-primary w-full justify-center text-xs"
        >
          <span className="material-symbols-outlined text-[16px]">
            {review.completed ? 'verified' : 'check_circle'}
          </span>
          {review.completed ? 'Daily Review Completed' : 'Complete Daily Review'}
        </button>
      </div>
    </CollapsiblePanel>
  );
}

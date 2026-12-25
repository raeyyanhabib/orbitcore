// src/components/ui/FirstRunModal.jsx
// Native <dialog> onboarding modal shown only on first launch.
// Uses closedby="none" + cancel prevention so profile setup cannot be accidentally dismissed.

import React, { useState, useEffect, useRef } from 'react';
import Icon from './Icon.jsx';

const STANDARD_OCCUPATIONS = ["Student", "Professional", "Freelancer", "Other"];

export default function FirstRunModal({ onComplete }) {
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [occupation, setOccupation] = useState("Student");
  const [customOccupation, setCustomOccupation] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentStep, setCurrentStep] = useState(0); // 0 = welcome, 1 = form
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog && dialog.open) dialog.close();
    };
  }, []);

  const validate = () => {
    if (!name.trim()) {
      setError("Please enter your name.");
      return false;
    }
    const ageNum = parseInt(age, 10);
    if (!age || isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
      setError("Please enter a valid age between 13 and 120.");
      return false;
    }
    if (occupation === "Other" && !customOccupation.trim()) {
      setError("Please describe your occupation.");
      return false;
    }
    setError("");
    return true;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    setIsSubmitting(true);

    const finalOccupation = occupation === "Other" ? customOccupation.trim() : occupation;

    window.electronAPI.sendTaskAction("saveSetting", { key: "userName", value: name.trim() });
    window.electronAPI.sendTaskAction("saveSetting", { key: "userAge", value: age });
    window.electronAPI.sendTaskAction("saveSetting", { key: "userOccupation", value: finalOccupation });
    window.electronAPI.sendTaskAction("saveSetting", { key: "firstRunComplete", value: "true" });

    // Brief flush window so SQLite writes complete before dismissing onboarding
    setTimeout(() => {
      setIsSubmitting(false);
      dialogRef.current?.close();
      onComplete?.();
    }, 350);
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="none"
      aria-labelledby="firstrun-title"
      className="orbit-dialog w-full max-w-md"
      // Guard Escape explicitly so onboarding remains required even if closedby is unsupported
      onCancel={(e) => e.preventDefault()}
    >
      <div className="surface-glass rounded-3xl overflow-hidden">
        <div className="h-1 w-full bg-primary" />

        <div className="p-8">
          {currentStep === 0 ? (
            <div className="text-center">
              <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-primary-container flex items-center justify-center">
                <Icon name="rocket_launch" size={38} className="text-on-primary-container" />
              </div>
              <h1 id="firstrun-title" className="text-3xl font-bold text-on-surface mb-3" style={{ letterSpacing: "-0.025em" }}>
                Welcome to OrbitCore
              </h1>
              <p className="text-on-surface-variant text-base mb-2">
                Your local-first focus engine and task tracker.
              </p>
              <p className="text-on-surface-variant/80 text-sm mb-8">
                Take 30 seconds to personalize your workspace before launch.
              </p>

              <div className="grid grid-cols-3 gap-3 mb-8 text-center">
                {[
                  { icon: "person", label: "Your Name" },
                  { icon: "school", label: "Your Field" },
                  { icon: "auto_awesome", label: "Smart Tips" },
                ].map((item) => (
                  <div key={item.label} className="bg-surface rounded-xl p-3 border border-outline-variant/40 flex flex-col items-center gap-1.5">
                    <Icon name={item.icon} size={20} className="text-primary" />
                    <span className="label-meta">{item.label}</span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                autoFocus
                onClick={() => setCurrentStep(1)}
                className="btn-focus w-full py-3.5 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Icon name="arrow_forward" size={18} />
                Get Started
              </button>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                  <Icon name="person" size={20} className="text-primary" />
                </div>
                <div>
                  <h1 id="firstrun-title" className="text-xl font-bold text-on-surface">
                    Your Profile
                  </h1>
                  <p className="text-sm text-on-surface-variant">Shapes local tips and research context</p>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <div>
                  <label htmlFor="firstrun-name" className="label-meta block mb-1.5">
                    What&apos;s your name?
                  </label>
                  <input
                    id="firstrun-name"
                    type="text"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setError(""); }}
                    placeholder="e.g., Raeyyan"
                    className="input-premium min-h-[44px] text-base"
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="firstrun-age" className="label-meta block mb-1.5">
                    How old are you?
                  </label>
                  <input
                    id="firstrun-age"
                    type="number"
                    value={age}
                    onChange={(e) => { setAge(e.target.value); setError(""); }}
                    placeholder="e.g., 20"
                    min={13}
                    max={120}
                    className="input-premium min-h-[44px] text-base"
                  />
                </div>

                <div>
                  <label htmlFor="firstrun-occupation" className="label-meta block mb-1.5">
                    What do you do?
                  </label>
                  <select
                    id="firstrun-occupation"
                    value={occupation}
                    onChange={(e) => { setOccupation(e.target.value); setError(""); }}
                    className="input-premium min-h-[44px] text-base cursor-pointer"
                  >
                    {STANDARD_OCCUPATIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>

                  {occupation === "Other" && (
                    <input
                      type="text"
                      aria-label="Describe your occupation"
                      value={customOccupation}
                      onChange={(e) => { setCustomOccupation(e.target.value); setError(""); }}
                      placeholder="e.g., Content Creator, Researcher..."
                      className="mt-2 input-premium min-h-[44px] text-base"
                      autoFocus
                    />
                  )}
                </div>

                {error && (
                  <div className="flex items-center gap-2 bg-error-container/30 border border-error/30 rounded-xl px-4 py-3" role="alert">
                    <Icon name="error" size={18} className="text-error" />
                    <span className="text-sm text-error">{error}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="btn-focus w-full py-3.5 font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Icon name="sync" size={18} className="animate-spin" />
                      Initializing...
                    </>
                  ) : (
                    <>
                      <Icon name="rocket_launch" size={18} />
                      Launch OrbitCore
                    </>
                  )}
                </button>
              </div>

              <p className="text-center text-xs text-on-surface-variant mt-5 flex items-center justify-center gap-1.5">
                <Icon name="lock" size={14} />
                All data stays locally on your device only.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Progress dots (transform scaleX only) */}
      <div className="flex justify-center gap-3 mt-4" aria-hidden="true">
        <div className={`w-2.5 h-2 rounded-full transition-transform duration-200 origin-center ${currentStep === 0 ? 'bg-primary scale-x-[2.2]' : 'bg-outline-variant'}`} />
        <div className={`w-2.5 h-2 rounded-full transition-transform duration-200 origin-center ${currentStep === 1 ? 'bg-primary scale-x-[2.2]' : 'bg-outline-variant'}`} />
      </div>
    </dialog>
  );
}

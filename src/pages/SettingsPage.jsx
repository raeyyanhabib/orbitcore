import React, { useState, useEffect } from 'react';
import Icon from '../components/ui/Icon.jsx';

function ThemePreviewCard({ themeKey, themeData, isActive, onSelect }) {
  const c = themeData.colors || {};
  const borderCol = c['outline-variant'] || 'var(--outline-variant)';

  return (
    <button
      type="button"
      onClick={() => onSelect && onSelect(themeKey)}
      aria-pressed={isActive}
      className={`min-h-[44px] p-4 rounded-xl transition-colors cursor-pointer text-left relative border ${
        isActive
          ? 'border-primary ring-2 ring-primary/60 shadow-lg'
          : 'border-outline-variant/50 hover:border-outline'
      }`}
      style={{
        background: 'var(--surface-container-high)',
        color: 'var(--on-surface)',
      }}
    >
      {/* Structured mini-UI preview reflecting actual background, surface & accent tokens */}
      <div
        className="w-full rounded-lg p-2.5 mb-3 flex gap-2 items-stretch"
        style={{
          background: c.background,
          border: `1px solid ${borderCol}`,
        }}
        aria-hidden="true"
      >
        <div
          className="w-6 rounded flex flex-col gap-1 p-1 shrink-0"
          style={{ background: c['surface-container'] }}
        >
          <span className="h-1.5 w-full rounded-sm" style={{ background: c.primary }} />
          <span className="h-1 w-3/4 rounded-sm opacity-60" style={{ background: c['on-surface-variant'] }} />
          <span className="h-1 w-3/4 rounded-sm opacity-40" style={{ background: c['on-surface-variant'] }} />
        </div>
        <div
          className="flex-1 rounded p-1.5 flex flex-col justify-between gap-1.5"
          style={{
            background: c.surface,
            border: `1px solid ${borderCol}`,
          }}
        >
          <div className="space-y-1">
            <span className="block h-1.5 w-2/3 rounded-sm" style={{ background: c['on-surface'] }} />
            <span className="block h-1 w-1/2 rounded-sm opacity-70" style={{ background: c['on-surface-variant'] }} />
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <span className="h-1.5 w-8 rounded-full" style={{ background: c.secondary }} />
            <span className="h-2.5 w-7 rounded-sm" style={{ background: c.primary }} />
          </div>
        </div>
      </div>

      {/* Compact 3-swatch token bar: background, surface, primary */}
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span
            className="w-5 h-2.5 rounded-sm"
            style={{ background: c.background, border: `1px solid ${borderCol}` }}
            title="Background"
          />
          <span
            className="w-5 h-2.5 rounded-sm"
            style={{ background: c.surface, border: `1px solid ${borderCol}` }}
            title="Surface"
          />
          <span
            className="w-5 h-2.5 rounded-sm"
            style={{ background: c.primary }}
            title="Accent"
          />
        </div>
        {isActive && (
          <Icon name="check_circle" size={18} className="text-primary" />
        )}
      </div>

      <h4 className="font-bold text-sm mb-0.5 text-on-surface">{themeData.name}</h4>
      <p className="text-xs text-on-surface-variant">{themeData.description}</p>
    </button>
  );
}

export default function SettingsPage({ settings, theme, themeName, onThemeChange, allThemes, toggleTheme }) {
  const [localSettings, setLocalSettings] = useState(settings || {});

  useEffect(() => {
    setLocalSettings(settings || {});
  }, [settings]);

  const updateSetting = (key, value) => {
    setLocalSettings(prev => ({ ...prev, [key]: value }));
    window.electronAPI.sendTaskAction("saveSetting", { key, value });
  };

  const handleExport = () => {
    window.electronAPI.sendTaskAction("exportSettings");
  };

  const handleImport = () => {
    window.electronAPI.sendTaskAction("importSettings");
  };

  const handleBackupDatabase = () => {
    window.electronAPI.sendTaskAction("backupDatabase");
  };

  const handleMinimizeToTrayToggle = (enabled) => {
    updateSetting("minimizeToTray", enabled ? "true" : "false");
    window.electronAPI.sendTaskAction("set-minimize-to-tray", { enabled });
  };

  const handleLaunchAtStartupToggle = (enabled) => {
    updateSetting("launchAtStartup", enabled ? "true" : "false");
    window.electronAPI.sendTaskAction("set-login-item", { enabled });
  };

  const handleOpacityChange = (val) => {
    updateSetting("orbitOpacity", val);
    window.electronAPI.sendTaskAction("set-orbit-opacity", { opacity: val });
  };

  const darkThemes = Object.entries(allThemes || {}).filter(([_, t]) => t.mode === 'dark');
  const lightThemes = Object.entries(allThemes || {}).filter(([_, t]) => t.mode === 'light');

  const sunSizePct = localSettings.orbitSunSize ?? 100;
  const planetScaleVal = Number(localSettings.orbitPlanetSize ?? 1);
  const widgetOpacityPct = Math.round(Number(localSettings.orbitOpacity ?? 0.75) * 100);

  return (
    <div className="w-full h-full pb-12 overflow-y-auto max-h-[calc(100vh-100px)] custom-scrollbar pr-2">
      {/* Header */}
      <div className="mb-8 mt-2">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-1 h-7 rounded-full" style={{ background: "var(--primary)" }} />
          <h1 className="text-[1.875rem] leading-tight font-bold text-on-surface" style={{ letterSpacing: "-0.03em" }}>Settings</h1>
        </div>
        <p className="text-sm pl-4 text-on-surface-variant">Customize your tracking and app preferences.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-7xl">

        {/* THEMES SELECTOR */}
        <div className="lg:col-span-2 surface-glass rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Icon name="palette" size={24} className="text-primary" />
              <div>
                <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Color Themes</h2>
                <p className="text-xs text-on-surface-variant">Select a dark or light palette tailored to your environment.</p>
              </div>
            </div>

            <div className="bg-surface p-1 rounded-xl border border-outline-variant/50 flex items-center gap-1">
              <button
                type="button"
                onClick={() => theme !== "dark" && toggleTheme && toggleTheme()}
                aria-pressed={theme === 'dark'}
                className={`min-h-[44px] min-w-[44px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  theme === 'dark' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Dark
              </button>
              <button
                type="button"
                onClick={() => theme !== "light" && toggleTheme && toggleTheme()}
                aria-pressed={theme === 'light'}
                className={`min-h-[44px] min-w-[44px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  theme === 'light' ? 'bg-primary-container text-on-primary-container' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Light
              </button>
            </div>
          </div>

          <div className="space-y-5">
            <div className="space-y-2.5">
              <h3 className="label-meta">Dark Themes</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {darkThemes.map(([key, themeData]) => (
                  <ThemePreviewCard
                    key={key}
                    themeKey={key}
                    themeData={themeData}
                    isActive={themeName === key}
                    onSelect={onThemeChange}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-outline-variant/40">
              <h3 className="label-meta">Light Themes</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {lightThemes.map(([key, themeData]) => (
                  <ThemePreviewCard
                    key={key}
                    themeKey={key}
                    themeData={themeData}
                    isActive={themeName === key}
                    onSelect={onThemeChange}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Orbit Mode Preferences */}
        <div className="lg:col-span-2 surface-glass rounded-2xl p-6 flex flex-col gap-6">
          <div className="flex items-center gap-3">
            <Icon name="public" size={20} className="text-primary" />
            <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Orbit Mode Preferences</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex flex-col gap-3 bg-surface p-4 rounded-xl border border-outline-variant/40">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="orbit-sun-size" className="text-sm font-semibold text-on-surface">
                  Sun Size
                </label>
                <span className="font-mono-num text-sm font-semibold text-primary text-right min-w-[5ch] shrink-0">
                  {sunSizePct}%
                </span>
              </div>
              <p className="label-meta">Core scale</p>
              <input
                id="orbit-sun-size"
                type="range"
                min="50"
                max="200"
                step="10"
                className="w-full accent-primary cursor-pointer min-h-[44px]"
                value={sunSizePct}
                onChange={(e) => updateSetting("orbitSunSize", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 bg-surface p-4 rounded-xl border border-outline-variant/40">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="orbit-planet-scale" className="text-sm font-semibold text-on-surface">
                  Planet Scale
                </label>
                <span className="font-mono-num text-sm font-semibold text-primary text-right min-w-[5ch] shrink-0">
                  {planetScaleVal}x
                </span>
              </div>
              <p className="label-meta">Task planets</p>
              <input
                id="orbit-planet-scale"
                type="range"
                min="0.5"
                max="2.0"
                step="0.1"
                className="w-full accent-primary cursor-pointer min-h-[44px]"
                value={localSettings.orbitPlanetSize ?? 1}
                onChange={(e) => updateSetting("orbitPlanetSize", e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 bg-surface p-4 rounded-xl border border-outline-variant/40">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="orbit-widget-opacity" className="text-sm font-semibold text-on-surface">
                  Widget Opacity
                </label>
                <span className="font-mono-num text-sm font-semibold text-primary text-right min-w-[5ch] shrink-0">
                  {widgetOpacityPct}%
                </span>
              </div>
              <p className="label-meta">Translucency</p>
              <input
                id="orbit-widget-opacity"
                type="range"
                min="0.3"
                max="1.0"
                step="0.05"
                className="w-full accent-primary cursor-pointer min-h-[44px]"
                value={localSettings.orbitOpacity ?? 0.75}
                onChange={(e) => handleOpacityChange(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            <div className="flex justify-between items-center gap-4 bg-surface p-4 rounded-xl border border-outline-variant/40">
              <div>
                <label htmlFor="orbit-display-mode" className="text-sm font-semibold text-on-surface block">
                  Display Mode
                </label>
                <p className="text-xs text-on-surface-variant">Window positioning style in Orbit Mode.</p>
              </div>
              <select
                id="orbit-display-mode"
                value={localSettings.orbitDisplayMode || "overlay"}
                onChange={(e) => updateSetting("orbitDisplayMode", e.target.value)}
                className="bg-surface-container text-on-surface text-xs rounded-lg px-3 py-2 min-h-[44px] border border-outline-variant cursor-pointer"
              >
                <option value="overlay">Transparent Overlay (Always on Top)</option>
                <option value="floating">Floating Window (Resizable)</option>
                <option value="pinned">Desktop Pinned (Behind Windows)</option>
              </select>
            </div>

            <div className="flex justify-between items-center gap-4 bg-surface p-4 rounded-xl border border-outline-variant/40">
              <div>
                <label htmlFor="orbit-always-on-top" className="text-sm font-semibold text-on-surface block">
                  Always On Top
                </label>
                <p className="text-xs text-on-surface-variant">Keep Orbit widget floating over active apps.</p>
              </div>
              <label
                htmlFor="orbit-always-on-top"
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
              >
                <input
                  id="orbit-always-on-top"
                  type="checkbox"
                  className="sr-only peer"
                  checked={localSettings.orbitHoverDefault !== "false"}
                  onChange={(e) => updateSetting("orbitHoverDefault", e.target.checked ? "true" : "false")}
                />
                <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-primary" />
              </label>
            </div>
          </div>
        </div>

        {/* User Profile panel */}
        <div className="surface-glass rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Icon name="person" size={20} className="text-primary" />
            <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>User Profile</h2>
          </div>

          <div className="flex flex-col gap-3">
            <div>
              <label htmlFor="profile-name" className="label-meta block mb-1">Name</label>
              <input
                id="profile-name"
                type="text"
                className="w-full bg-surface text-on-surface text-sm rounded-xl px-3 py-2 min-h-[44px] border border-outline-variant"
                value={localSettings.userName || ""}
                onChange={(e) => updateSetting("userName", e.target.value)}
                placeholder="e.g. Raeyyan"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-age" className="label-meta block mb-1">Age</label>
                <input
                  id="profile-age"
                  type="number"
                  className="w-full bg-surface text-on-surface text-sm rounded-xl px-3 py-2 min-h-[44px] border border-outline-variant"
                  value={localSettings.userAge || ""}
                  onChange={(e) => updateSetting("userAge", e.target.value)}
                  placeholder="e.g. 20"
                />
              </div>
              <div>
                <label htmlFor="profile-occupation" className="label-meta block mb-1">Occupation</label>
                <select
                  id="profile-occupation"
                  className="w-full bg-surface text-on-surface text-sm rounded-xl px-3 py-2 min-h-[44px] border border-outline-variant cursor-pointer"
                  value={localSettings.userOccupation || "Student"}
                  onChange={(e) => updateSetting("userOccupation", e.target.value)}
                >
                  <option value="Student">Student</option>
                  <option value="Professional">Professional</option>
                  <option value="Freelancer">Freelancer</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Display panel */}
        <div className="surface-glass rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Icon name="desktop_windows" size={20} className="text-primary" />
            <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Display &amp; Focus</h2>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="beginner-mode-toggle" className="text-sm font-semibold text-on-surface block">
                Beginner Mode
              </label>
              <p className="text-xs text-on-surface-variant">Show only Today tasks and Focus controls (hides Analytics &amp; Reminders).</p>
            </div>
            <label
              htmlFor="beginner-mode-toggle"
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
            >
              <input
                id="beginner-mode-toggle"
                type="checkbox"
                className="sr-only peer"
                checked={localSettings.beginnerMode === "true"}
                onChange={(e) => updateSetting("beginnerMode", e.target.checked ? "true" : "false")}
              />
              <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-primary" />
            </label>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="auto-stop-select" className="text-sm font-semibold text-on-surface block">
                Auto-Stop Focus Timer
              </label>
              <p className="text-xs text-on-surface-variant">Automatically pause a Focus Session after this duration.</p>
            </div>
            <select
              id="auto-stop-select"
              value={localSettings.autoStopMinutes || "120"}
              onChange={(e) => updateSetting("autoStopMinutes", e.target.value)}
              className="bg-surface text-on-surface text-xs rounded-lg px-3 py-2 min-h-[44px] cursor-pointer border border-outline-variant"
            >
              <option value="30">30 min</option>
              <option value="60">60 min</option>
              <option value="120">2 hours</option>
              <option value="0">Off</option>
            </select>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="focus-interval-select" className="text-sm font-semibold text-on-surface block">
                Focus Interval Mode
              </label>
              <p className="text-xs text-on-surface-variant">Optional Pomodoro block countdown inside the status bar.</p>
            </div>
            <select
              id="focus-interval-select"
              value={localSettings.focusIntervalMode || "free"}
              onChange={(e) => updateSetting("focusIntervalMode", e.target.value)}
              className="bg-surface text-on-surface text-xs rounded-lg px-3 py-2 min-h-[44px] cursor-pointer border border-outline-variant"
            >
              <option value="free">Free Focus</option>
              <option value="25/5">Pomodoro 25 / 5</option>
              <option value="50/10">Deep Work 50 / 10</option>
            </select>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="minimize-tray-toggle" className="text-sm font-semibold text-on-surface block">
                Minimize to System Tray
              </label>
              <p className="text-xs text-on-surface-variant">Keep monitoring silently in the Windows tray when closing.</p>
            </div>
            <label
              htmlFor="minimize-tray-toggle"
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
            >
              <input
                id="minimize-tray-toggle"
                type="checkbox"
                className="sr-only peer"
                checked={localSettings.minimizeToTray === "true"}
                onChange={(e) => handleMinimizeToTrayToggle(e.target.checked)}
              />
              <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-primary" />
            </label>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="launch-startup-toggle" className="text-sm font-semibold text-on-surface block">
                Launch at Windows Startup
              </label>
              <p className="text-xs text-on-surface-variant">Start OrbitCore quietly in the background when you sign in.</p>
            </div>
            <label
              htmlFor="launch-startup-toggle"
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
            >
              <input
                id="launch-startup-toggle"
                type="checkbox"
                className="sr-only peer"
                checked={localSettings.launchAtStartup === "true"}
                onChange={(e) => handleLaunchAtStartupToggle(e.target.checked)}
              />
              <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-primary" />
            </label>
          </div>

          <div className="flex justify-between items-center gap-4 pt-2">
            <div>
              <label htmlFor="animations-toggle" className="text-sm font-semibold text-on-surface block">
                Animations
              </label>
              <p className="text-xs text-on-surface-variant">Enable floating and orbit visual effects.</p>
            </div>
            <label
              htmlFor="animations-toggle"
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
            >
              <input
                id="animations-toggle"
                type="checkbox"
                className="sr-only peer"
                checked={localSettings.animations !== "false"}
                onChange={(e) => updateSetting("animations", e.target.checked ? "true" : "false")}
              />
              <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-primary" />
            </label>
          </div>
        </div>

        {/* Monitoring panel */}
        <div className="surface-glass rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Icon name="track_changes" size={20} className="text-secondary" />
            <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Monitoring</h2>
          </div>

          <div className="flex justify-between items-center gap-4">
            <div>
              <label htmlFor="polling-interval-select" className="text-sm font-semibold text-on-surface block">
                Polling Interval
              </label>
              <p className="text-xs text-on-surface-variant">Frequency of window checking.</p>
            </div>
            <select
              id="polling-interval-select"
              value={localSettings.checkInterval || "3"}
              onChange={(e) => updateSetting("checkInterval", e.target.value)}
              className="bg-surface text-on-surface text-xs rounded-lg px-3 py-2 min-h-[44px] border border-outline-variant cursor-pointer"
            >
              <option value="1">1s (Aggressive)</option>
              <option value="3">3s (Balanced)</option>
              <option value="5">5s (Battery Saver)</option>
            </select>
          </div>

          <div className="flex justify-between items-center gap-4">
            <div>
              <label htmlFor="research-toggle" className="text-sm font-semibold text-on-surface block">
                DuckDuckGo Research
              </label>
              <p className="text-xs text-on-surface-variant">Auto-fetch tips for new tasks.</p>
            </div>
            <label
              htmlFor="research-toggle"
              className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] cursor-pointer shrink-0"
            >
              <input
                id="research-toggle"
                type="checkbox"
                className="sr-only peer"
                checked={localSettings.researchEnabled !== "false"}
                onChange={(e) => updateSetting("researchEnabled", e.target.checked ? "true" : "false")}
              />
              <div className="relative w-11 h-6 bg-surface-variant rounded-full peer peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-secondary" />
            </label>
          </div>
        </div>

        {/* Data panel */}
        <div className="surface-glass rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <Icon name="database" size={20} className="text-error" />
            <h2 className="text-lg font-bold text-on-surface" style={{ letterSpacing: "-0.025em" }}>Data Management</h2>
          </div>

          <div className="flex justify-between items-center gap-4">
            <div>
              <h3 className="text-sm font-semibold text-on-surface">Backup &amp; Export</h3>
              <p className="text-xs text-on-surface-variant">Configurations and time logs.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleImport}
                title="Import Settings"
                className="btn-secondary text-xs px-3 py-2"
              >
                <Icon name="upload" size={16} /> Import
              </button>
              <button
                type="button"
                onClick={handleExport}
                title="Export Settings"
                className="btn-secondary text-xs px-3 py-2"
              >
                <Icon name="download" size={16} /> Export
              </button>
              <button
                type="button"
                onClick={handleBackupDatabase}
                title="Create Online SQLite Backup"
                className="btn-secondary text-xs px-3 py-2"
              >
                <Icon name="save" size={16} /> Backup DB
              </button>
            </div>
          </div>

          <div className="flex justify-between items-center gap-4">
            <div>
              <label htmlFor="log-retention-select" className="text-sm font-semibold text-on-surface block">
                Log Retention
              </label>
              <p className="text-xs text-on-surface-variant">Focus monitoring history duration.</p>
            </div>
            <select
              id="log-retention-select"
              value={localSettings.retentionDays || "90"}
              onChange={(e) => updateSetting("retentionDays", e.target.value)}
              className="bg-surface text-on-surface text-xs rounded-lg px-3 py-2 min-h-[44px] border border-outline-variant cursor-pointer"
            >
              <option value="30">30 Days</option>
              <option value="90">90 Days</option>
              <option value="365">1 Year</option>
            </select>
          </div>
        </div>

      </div>
    </div>
  );
}

// src/renderer/constants/priority.js
// Single source of truth for Three.js hex colors and accessible UI priority badges.

export const PRIORITY_HEX = {
  High: "#FF6464",
  Medium: "#F0A36E",
  Low: "#6BD8CB",
};

export const PRIORITY_BADGE = {
  High: {
    color: "var(--status-error)",
    icon: "error",
    label: "HIGH",
    bg: "bg-error/10 text-error",
    tooltip: "High Priority · Tackle first",
  },
  Medium: {
    color: "var(--status-warning)",
    icon: "warning",
    label: "MED",
    bg: "bg-secondary/10 text-secondary",
    tooltip: "Medium Priority",
  },
  Low: {
    color: "var(--status-info)",
    icon: "check_circle",
    label: "LOW",
    bg: "bg-primary/10 text-primary",
    tooltip: "Low Priority",
  },
};

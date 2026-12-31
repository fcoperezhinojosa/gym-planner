---
version: "alpha"
name: Gym Planner
description: Editorial athletic precision paired with Atmospheric Glass depth for training, nutrition, and daily wellbeing.
colors:
  background: "#f8f9fd"
  surface: "#f2f5fc"
  surface-elevated: "#ffffff"
  surface-subtle: "#e9eef9"
  border: "#e2e8f5"
  on-background: "#0e1530"
  on-surface: "#0e1530"
  on-surface-muted: "#525b75"
  accent: "#2f55f4"
  on-accent: "#ffffff"
  accent-soft: "#e4e9ff"
  accent-ink: "#233282"
  navy: "#0b1228"
  navy-surface: "#121b38"
  on-navy: "#edf2ff"
  on-navy-muted: "#9aa8cf"
  periwinkle: "#a9baff"
  mint: "#ddf3e6"
  mint-ink: "#165233"
  good: "#15803d"
  warn: "#b45309"
  warn-soft: "#fef3c7"
  danger: "#dc2626"
  glass-fill: "rgba(255, 255, 255, 0.07)"
  glass-fill-elevated: "rgba(255, 255, 255, 0.12)"
  glass-border: "rgba(255, 255, 255, 0.14)"
typography:
  hero-display:
    fontFamily: Space Grotesk
    fontSize: 80px
    fontWeight: "700"
    lineHeight: 80px
    letterSpacing: -0.038em
  section-heading:
    fontFamily: Space Grotesk
    fontSize: 40px
    fontWeight: "700"
    lineHeight: 44px
    letterSpacing: -0.025em
  body:
    fontFamily: Geist
    fontSize: 16px
    fontWeight: "400"
    lineHeight: 26px
  small:
    fontFamily: Geist
    fontSize: 14px
    fontWeight: "500"
    lineHeight: 20px
rounded:
  sm: 0.5rem
  md: 0.875rem
  lg: 1.25rem
  xl: 1.75rem
  full: 9999px
spacing:
  unit: 8px
  section-y: 96px
  container-x: 24px
  gutter: 32px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.full}"
    height: 48px
    padding: 0 28px
  button-primary-on-dark:
    backgroundColor: "{colors.on-navy}"
    textColor: "{colors.navy}"
    rounded: "{rounded.full}"
    height: 48px
    padding: 0 28px
  segmented-control:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.on-surface-muted}"
    rounded: "{rounded.full}"
    padding: 4px
  glass-panel:
    backgroundColor: "{colors.glass-fill}"
    textColor: "{colors.on-navy}"
    rounded: "{rounded.xl}"
    padding: 28px
---

## Visual Direction

Gym Planner combines **editorial athletic clarity** on crisp architectural light surfaces with **Atmospheric Glass** depth (`#0b1228` obsidian navy, layered cobalt/emerald ambient light fields, and frosted translucent panels) for high-focus dark stages like El Reto Semanal and Instinct on WhatsApp.

### Core Principles

1. **Typography carries the page, not decorative chrome.**
   - Two font families only: **Space Grotesk** for display/headings and **Geist** for UI/body.
   - Numeric readouts (kg, kcal, RIR, streaks) use `font-variant-numeric: tabular-nums` on the primary font rather than a third monospace font.
   - Strict 3-size body discipline (`section-heading`, `body`, `small`), reserving architectural scale exclusively for the hero `<h1>` and brand wordmark.
   - Zero pre-heading eyebrow pills, zero decorative non-interactive badges above headings or inside cards, and zero `ALL CAPS` micro-labels.

2. **Spatial pacing over template repetition.**
   - Borderless top navigation bleeding over the hero's ambient light mesh at `y = 0`, transitioning into a frosted glass bar on scroll.
   - Full-width centered monumental hero rising directly above the live interactive app carousel.
   - Below the fold: alternating pacing across an asymmetric split (Motivación + Atmospheric Glass Reto), a hairline-divided editorial index + interactive RIR workbench, a serene tinted Wellbeing studio, a full-bleed Atmospheric Glass dark stage for AI Nutrition + Instinct WhatsApp, and a crisp architectural closing CTA.

3. **No nested card cages or button walls.**
   - Group content with whitespace, `1px` hairlines, and subtle surface tint instead of bordered boxes inside bordered boxes.
   - Use connected segmented controls (`role="tablist"` / `role="radiogroup"`) for mode switches rather than scattered pill buttons.
   - At most one primary CTA per marketing section.

4. **Accessibility & modern web craft.**
   - WCAG AA contrast (`>= 4.5:1`) on both light (`#0e1530` / `#525b75` on `#f8f9fd`) and dark (`#edf2ff` / `#9aa8cf` on `#0b1228`) surfaces.
   - Full keyboard support (`focus-visible` rings, semantic landmarks, proper ARIA roles).
   - Brisk `cubic-bezier(0.22, 1, 0.36, 1)` transitions animating only `transform` and `opacity`, honoring `prefers-reduced-motion`.

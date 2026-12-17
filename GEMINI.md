---
description: OZO Original Matte UI Design Rule (Admin Panel, Doctor Portal, & All New Pages)
---

# OZO UI Design Standard (Mandatory for All New & Updated Pages)

Always match the original OZO matte UI style (as seen in `src/pages/admin/Orders.jsx`): clean, minimal, uniform dark/light matte surfaces with zero loud colorful borders or gradient box backgrounds.

## 1. Surfaces, Cards & Borders (No Colorful Card Borders or Gradient Boxes)
- **Header Banner Card:** `bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-100 dark:border-white/5 shadow-premium p-6`
  - Page title uses crisp gradient/accent text (`text-2xl sm:text-3xl font-black text-gradient` or solid clean white/teal) — keep the container itself matte neutral.
- **KPI / Metric Cards & Section Panels:** `bg-white dark:bg-[#1a1a1a] rounded-2xl border border-gray-100 dark:border-white/5 shadow-sm` (or `dark:bg-[#141416] border-gray-200/80 dark:border-white/[0.07]` inside Doctor Portal).
  - **NEVER** put colored borders (`border-emerald-500/*`, `border-purple-500/*`, `border-sky-500/*`, `border-amber-500/*`) or colored gradient backgrounds (`bg-gradient-to-br from-...`) on outer cards, headers, subscription cards, schedule blocks, or metric cards.
  - **NEVER** use violet, purple, or fuchsia colors (`purple-*`, `violet-*`, `fuchsia-*`, `indigo-*`) anywhere in the UI (buttons, sliders, toggle switches, KPI accents, badges, or split meters). Use OZO's **Teal / Emerald** primary palette (`teal-600`, `emerald-500`) alongside neutral surfaces and subtle `sky`/`amber`/`rose` status pills where appropriate.
  - Use **color strictly inside**:
    1. Small top-right icon chips (`p-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600`).
    2. Metric numbers (`text-gray-900 dark:text-white`, `text-amber-600`, `text-blue-600`, `text-emerald-600`).
    3. Compact status pills (`Paid`, `Pending`, `Active`) and primary action buttons (`bg-teal-600` / `bg-emerald-600`).
- **Inner / Secondary Containers & Inputs:** `bg-gray-50 dark:bg-white/[0.03]` or `dark:bg-white/5` with subtle neutral border `border-gray-200/80 dark:border-white/10`.

## 2. Minimal Copy + Hover `ⓘ` Tooltips (`InfoTip`)
- Keep headings, KPI cards, and sections free of long explanatory paragraphs or stacked sub-lines.
- Put detailed explanations, formulas, and secondary breakdowns inside a hover/focus **`ⓘ` (`InfoTip`)** icon next to the title or metric label (aligned cleanly so tooltips never clip off-screen or inside `overflow-hidden`).

## 3. Consistent Domain Separation & Net Figures
- **Doctor Portal:** Show only net earnings after platform fee deduction (`doctor_net_amount`) across Doctor Dashboard, Overview, Live Queue, and Earnings views. Hide In-Clinic OPD fees/timings/fields whenever In-Clinic OPD is locked without an active Clinic Pro subscription.
- **Tables & Filter Bars:** Place search + crisp status filter chips in a single matte card above a clean horizontal-scroll table with subtle dividers (`divide-gray-100 dark:divide-white/5`).

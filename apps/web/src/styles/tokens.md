# FoodNest design tokens

Tokens live in `src/app/globals.css` (`@theme`). Use the Tailwind utilities they generate
(`bg-canvas`, `text-ink-muted`, `bg-accent`, `border-border`, `rounded-md`, `shadow-card`).
Never hard-code hex values in components.

## Principles
- **Quiet chrome, one accent.** Warm neutrals for surfaces; chili red only for primary actions,
  selected state and key prices. Success/warning/danger are status-only.
- **Every screen has four states:** loading (Skeleton), empty (EmptyState), error (ErrorState
  with retry), success.
- **Touch first.** Interactive targets are at least 44x44px. Mobile layout is designed first.
- **Motion is functional.** 150-250ms, `--ease-out`, transform/opacity only, respects
  `prefers-reduced-motion`.
- **Accessible by default.** Visible focus ring, labelled controls, 4.5:1 text contrast.

## Scale
- Type: 12 / 14 / 16 / 18 / 24 / 32 (`text-xs` … `text-3xl`); body 16, dense UI 14.
- Spacing: 4px base (`1` = 4px). Section gaps 24/32, card padding 16/20.
- Radius: sm 6 (inputs, badges), md 10 (buttons, cards), lg 16 (sheets, hero).

Dark mode is out of scope for Module 0 and will be added as a token override layer later.

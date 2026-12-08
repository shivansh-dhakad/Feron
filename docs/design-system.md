# Design system

Tokens live in `frontend/src/styles/tokens.css` and are the only place colors are defined. Components consume semantic tokens (`--color-primary`, `--color-link`, ...), never raw hex values.

## Brand palette (official)

| Theme | Token | Value | Role |
| --- | --- | --- | --- |
| Light | Brushed Aluminum | `#F4F6F8` | Application background |
| Light | Steel Tint | `#EAEEF3` | Cards, panels, sidebar |
| Light | Oxide Rust | `#C84B20` | Primary actions, brand mark |
| Light | Blueprint Cobalt | `#1D5FA7` | Links, active navigation, analytical data, focus ring |
| Dark | Grease Canvas | `#111312` | Application background |
| Dark | Moly Surface | `#191C1A` | Cards, panels, sidebar |
| Dark | Copper Rust | `#E06336` | Primary actions, brand mark |
| Dark | Grease Gold | `#D4A338` | Warnings, selected indicators, focus ring |

## Derived colors (need design sign-off)

The brand palette defines four colors per theme. A working UI also needs text, border and status colors, and these were derived rather than taken from the brand:

- Text and border neutrals in both themes.
- Status colors: success (green), danger (red), and in light theme a dark amber for warning. In dark theme, info is a lightened cobalt (`#6FA8E6`) and links use a lightened copper (`#E8845C`) because cobalt is not in the dark palette.
- White text on Copper Rust fails WCAG AA (3.5:1), so primary buttons in dark theme use the canvas color `#111312` (5.3:1).
- Oxide Rust is 4.3:1 on Brushed Aluminum, below AA for small text, so it is used for fills and large elements only; links use Cobalt.

Replace these values in `tokens.css` if the brand team specifies others, then run the contrast check.

## Verification

`npm run check:contrast -w @maintiq/web` reads `tokens.css` and checks 20 foreground/background pairs per theme (4.5:1 for text, 3:1 for focus rings, input borders and primary fills). It must pass before token changes are merged.

## Typography

Barlow (body), Barlow Semi Condensed (headings, labels, buttons) and IBM Plex Mono (identifiers, readings, status detail). Fonts are self-hosted through `@fontsource`, so no third-party font requests are made.

## Layout and responsiveness

Mobile-first. Breakpoints: 640, 768, 1024, 1280 px. At 1024 px and above the sidebar is fixed; below it navigation moves into a drawer. Spacing is a 4 px scale (`--space-1` to `--space-8`).

## Components (`frontend/src/components/ui`)

Button, Input, Select, Card, Modal, Drawer, Badge, Tooltip, Skeleton, EmptyState, ErrorState, LoadingIndicator, PageHeader, ResponsiveContainer. Modal and Drawer share `useDialog` (Escape, focus trap, focus restore, scroll lock). Status is always communicated with text in addition to color. A live reference is available in development builds at `/design-system`; it is excluded from production bundles.

## Landing page & industrial photography

The public landing page (`/`) uses shared design tokens and UI primitives alongside local WebP photographs in `frontend/public/images/` (`electric-motor.webp`, `factory-environment.webp`, `industrial-machinery.webp`, `vibration-monitoring.webp`, `maintenance-engineer.webp`) with explicit dimensions and aspect ratios to reduce layout shift.

## Analytics and accessibility scope

Recharts is used for live organization-scoped workspace views. Component tests and the token contrast script do not replace browser/device testing, screen-reader validation, or a full WCAG audit. Those checks remain deployment/release work.

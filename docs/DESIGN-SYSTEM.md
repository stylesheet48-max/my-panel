# DESIGN SYSTEM — MY PANEL (Aether Prism Light Glassmorphism)

**Status**: Approved and Implemented (User directed custom local design system on 2026-12-15 — `UD-01` & `UD-04` resolved).

## 1. Visual Architecture
- **Typography**: Bundled offline `Inter` (`@fontsource/inter` weights 400, 500, 600, 700).
- **Glass Surfaces**: Translucent frosted light glass (`rgba(255,255,255,0.68)` / `0.84` elevated), `22px` backdrop blur (toggleable in Performance Settings for low-memory Android devices), inner specular highlights.
- **Redesigned Sidebar**: Preserves the exact 5 PRD items (`Home`, `Get Repository`, `Instagram`, `Terms`, `Privacy`) with multi-stop glass gradients and vibrant active pills.

## 2. Selectable Multi-Color Ambient Background Themes (`src/index.css`)
1. `rose-prism` *(Default)* — Rose Pink, Magenta Berry, Violet Purple, Aqua Cyan & Coral Peach
2. `glacier-cyan` — Ice Sky, Aqua Cyan & Periwinkle Violet orbs
3. `aurora-teal` — Mint Seafoam, Luminous Teal & Soft Lavender orbs
4. `oceanic-sapphire` — Crystal Azure, Cobalt Mist & Rose Quartz orbs
5. `prismatic-mist` — Iridescent Pearl, Peach Coral & Mint Sky orbs
6. `morning-prism` — Sunlit Gold Mist, Sky Blue & Soft Lilac orbs

## 3. Accent Colors, Density, Scale & Tactile Audio
- **Accents**: Rose Pink (`pink`, default), Sapphire Blue (`blue`), Glacier Cyan (`cyan`), Aurora Teal (`teal`).
- **Density**: `comfortable` (`20px` card padding) and `compact` (`14px` card padding).
- **Font Scale**: `sm` (`13px`), `md` (`14px`), `lg` (`16px`).
- **Tactile Sound Engine (`src/utils/sound.ts`)**: Pure Web Audio API synthesizer (`tap`, `navigate`, `success`, `error`) requiring zero external audio assets; toggleable via topbar button or Settings → Appearance.

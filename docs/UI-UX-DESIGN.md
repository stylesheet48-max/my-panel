# UI/UX DESIGN SPECIFICATION — MY PANEL

## 1. Visual Direction (PRD §18)
- **Theme Mode**: Premium Light Glassmorphism
- **Language**: English
- **Typography**: `Inter` (loaded locally/bundled offline-first for zero internet dependency)
- **Tone**: Operational cPanel / SaaS-grade clarity — clean, readable, responsive, zero decorative fake controls.

## 2. HTML Reference Redesign Rules (§18.4)
- **Preserved**: Original Sidebar structure, hierarchy, and navigation items (`Home`, `Get Repository`, `Instagram`, `Terms`, `Privacy`).
- **Redesigned**:
  - Sidebar colors & active styling updated to match the approved light glassmorphism palette.
  - Remaining main content UI redesigned with unified glass surfaces, structured cards, and responsive layout.
  - Background photographs and theme accents updated per approved visual direction.
- **Gating Rule**: Exact final colors, background imagery assets, spacing constants, and theme presets MUST be finalized only after inspecting the user's supplied HTML reference (`UD-01`). Do not fabricate an unapproved theme catalog.

## 3. Accessibility & Responsiveness (§25)
- Minimum touch target: `48dp × 48dp` (`44px × 44px` minimum web/WebView equivalent).
- Text contrast: WCAG AA minimum (`>= 4.5:1` for body text on frosted glass surfaces — enforce semi-opaque light backing scrims over background photographs so readability never degrades).
- Small-screen Android behavior: Collapsible drawer/bottom-accessible Sidebar toggle on narrow viewports (`< 768dp`), persistent rail/sidebar on tablet/landscape (`>= 768dp`).
- Vertical scrolling enabled on all dense forms and tables; zero clipped action buttons.

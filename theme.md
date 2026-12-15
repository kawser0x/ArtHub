# ArtHub theme guide

ArtHub should feel like a gallery with warm paper walls, dark green signage and small terracotta exhibition labels. Let each artwork supply most of the color. Use green for actions, terracotta for editorial emphasis and reserved status colors for feedback.

This is the proposed design for the Next.js, TypeScript, HeroUI and Tailwind client. Light mode is the default. The dark palette is ready for the optional theme switch in the project plan.

## 1. Color reference

Use the names below as CSS custom properties with an `--ah-` prefix. For example, use `var(--ah-primary)` for a link. Keep the hex values in one global theme file.

| Token | Light | Dark | Use |
|---|---|---|---|
| `canvas` | `#F8F6F1` | `#151916` | Page |
| `surface` | `#FFFFFF` | `#202622` | Cards, menus, dialogs and fields |
| `subtle` | `#EFECE4` | `#2B332E` | Section bands, skeletons and image mats |
| `ink` | `#212820` | `#F7F5EF` | Headings, prices and body copy |
| `muted` | `#535F57` | `#B9C5BC` | Captions, hints and placeholders |
| `line` | `#DDDDD4` | `#404B44` | Decorative dividers |
| `outline` | `#778078` | `#8C9A91` | Input and secondary button boundaries |
| `primary` | `#155546` | `#92DFC3` | Main actions, links and active icons |
| `hover` | `#104438` | `#AEF0D7` | Hovered primary action |
| `pressed` | `#0A352B` | `#73CFAF` | Pressed primary action |
| `on-primary` | `#FFFFFF` | `#10281F` | Content on all primary fills |
| `selected` | `#DDEFE6` | `#243F35` | Active rows, filters and navigation |
| `accent` | `#994327` | `#FFB799` | Editorial labels and featured markers |
| `accent-soft` | `#FAE7DB` | `#472D24` | Featured badge background |
| `focus` | `#5942BA` | `#C4B6FF` | Keyboard focus ring |
| `success` | `#19603B` | `#9DE5B2` | Paid and verified |
| `success-soft` | `#E3F4E7` | `#1C392A` | Success background |
| `warning` | `#794900` | `#FFCE80` | Pending and expiring |
| `warning-soft` | `#FFF1CF` | `#423319` | Warning background |
| `danger` | `#A32934` | `#FFA7AF` | Errors and destructive actions |
| `danger-soft` | `#FCE7E9` | `#47252C` | Error background |
| `danger-hover` | `#841D29` | `#FFC2C7` | Hovered destructive action |
| `on-danger` | `#FFFFFF` | `#350E14` | Destructive button text |
| `info` | `#21558B` | `#A9D3FF` | Informational notices |
| `info-soft` | `#E6F1FE` | `#23384E` | Information background |

Use solid colors for text and buttons. Keep artwork images in their original colors in both modes. Never apply a page-wide inversion, tinted filter or dark overlay to the art. Use a solid surface behind any controls over images.

## 2. Typography and layout

| Element | Typeface and weight | Desktop size / line height | Mobile size / line height |
|---|---|---|---|
| Wordmark | Source Serif 4 bold | 28 / 32 | 24 / 28 |
| Home headline | Source Serif 4 semibold | 64 / 70 | 38 / 44 |
| Page title | Source Serif 4 semibold | 44 / 52 | 32 / 38 |
| Section title | Source Serif 4 semibold | 32 / 40 | 26 / 32 |
| Card title | Inter semibold | 18 / 26 | 16 / 24 |
| Price | Inter semibold, tabular numbers | 20 / 28 | 16 / 24 |
| Body and inputs | Inter regular | 16 / 26 | 16 / 24 |
| Buttons and navigation | Inter semibold | 15 / 20 | 15 / 20 |
| Metadata | Inter regular | 14 / 20 | 14 / 20 |
| Badges | Inter semibold | 12 / 16 | 12 / 16 |

All dimensions are in CSS pixels. Load fonts through next/font with Georgia and system-ui fallbacks. Use sentence case. Reserve uppercase for short exhibition labels. Limit descriptions to 68 characters per line where practical.

- Use a 4 px spacing unit. Use 8 between related controls, 16 inside cards, 24 between groups and 32 inside desktop panels.
- Center public content within 1280 px. Use 16 px side padding below 640 px, 24 from 640 and 40 from 1024. Separate sections by 48, 64 and 88 px respectively.
- Use 2 artwork columns on phones, 3 from 640 px and 4 from 1024 px. Use gaps of 12, 20 and 24 px. Let controls wrap before they overlap.
- Use 10 px corners for controls, 14 for cards, 18 for dialogs and full rounding for avatars and badges. Use a 1 px line border on panels. Reserve shadows for elevated menus, dialogs and hovered cards.
- Use consistent 20 px outline icons with a 2 px stroke. Give every icon-only control an accessible name and a 44 × 44 px target.

## 3. Buttons and interactive states

Use one filled primary action per decision group. Keep a consistent 44 px minimum height, 18 px horizontal padding and 8 px icon gap. Use 48 px for checkout and the home call to action. Stack long actions at narrow widths.

| Variant | Default | Hover | Pressed | Examples |
|---|---|---|---|---|
| Primary | on-primary on primary | on-primary on hover | on-primary on pressed | Browse Artworks, Buy Now, Save changes |
| Secondary | primary on surface, outline border | selected fill, primary border | selected fill, inset primary border | Edit, Cancel, Back |
| Quiet | primary on transparent neutral background | subtle fill | selected fill | Clear filters, View all |
| Destructive | on-danger on danger | on-danger on danger-hover | same with inset border | Confirm deletion |
| Destructive quiet | danger on surface | danger-soft fill | danger-soft with danger border | Remove, Delete comment |
| Link | underlined primary | thicker underline | double underline | Artist name, Resend email |
| Google sign-in | ink on surface with outline border | subtle fill | selected fill | Continue with Google |

- Focus-visible uses a 3 px focus ring with 3 px surface gap. Keep the ring outside clipping containers. Hover never replaces focus.
- Disabled controls use muted on subtle with no shadow or hover. Provide the reason nearby, such as “You own this artwork.” Avoid opacity on the whole control.
- Busy buttons retain width and foreground color, display a spinner and a verb such as “Saving…”, expose aria-busy and prevent duplicate submission.
- Toggles use selected with primary text, a check icon and aria-pressed. A saved heart is filled primary. Destructive red stays reserved for errors and removal.
- Animate color and shadow over 150 ms. Limit hover lift to 2 px on pointer devices. Honor reduced motion by removing transforms, shimmer and automatic slide changes.

## 4. Cards and content

| Component | Composition and color |
|---|---|
| Artwork | Surface with a line border and 14 px corners. Place a 4:5 subtle image mat above the title, muted artist link and ink price. Fit the full artwork inside the mat. Keep the title to two lines and align prices along the bottom. |
| Featured artwork | Use the artwork card with an accent-on-accent-soft “Featured” label. Place the badge in the metadata area. |
| Artist | Surface, 56 px circular portrait, ink name, muted sales count and primary profile link. Show rank as text. |
| Category | Use an artwork thumbnail beside an ink category name. Highlight the chosen category with selected, a primary border and a check. |
| Subscription | Surface, ink plan name and monthly price, muted purchase allowance. Mark the current plan with a selected badge. Give the upgrade action primary emphasis. |
| Dashboard statistic | Surface, muted label, large tabular ink value and labeled trend. Include arrows and signed values. |
| Purchase | Show thumbnail, title, artist, transaction date, amount and labeled status. Keep payment details on a neutral background. |
| Comment | Avatar and ink name above muted time and body copy in ink. Separate comments with line. Show quiet edit and destructive quiet delete only to the author. |

Use a title link with a generous hit area. Keep save, artist and edit controls separate from the link so keyboard users can access each action. Use a visible focus ring and primary border on hover. Sold items retain their image, title and details link. Use an ink-on-subtle “Sold” badge and disable repeat checkout when applicable.

## 5. Page and section map

| Section | Background | Content and emphasis |
|---|---|---|
| Header | surface with line below | Primary wordmark, ink links, active primary underline and aria-current. Use a role-aware dashboard menu and a mobile drawer. |
| Hero | canvas | Left-align “Discover & Buy Original Art” in ink above muted supporting copy and a primary Browse Artworks button. Place artwork beside it with an accent caption below. Stack on mobile. |
| Featured Artworks | canvas | Six cards in three columns on desktop and two on phones. Place a quiet View all action beside the heading. |
| Top Artists | subtle | Three artist cards ranked by sales. Stack on small screens. |
| Art Categories | canvas | Linked category tiles open Browse with the corresponding filter selected. |
| Browse | canvas | Surface search and filter bar, selected filter chips, muted result count and primary current page with on-primary text. Use a mobile filter drawer. |
| Artwork details | canvas | Full image on subtle, surface purchase panel, ink title and price, primary artist link, muted metadata. Place comments below. Owners see Edit and Delete controls. |
| Login and registration | subtle | Center a surface panel up to 440 px wide. Use a buyer/artist selector, visible field labels, primary submit and secondary Google action. |
| Verify email | canvas | Surface panel with masked destination, info instructions, resend link and countdown. Show success after confirmation or warning for expired links. |
| Checkout and return | canvas | Surface order summary, prominent total and primary checkout action. Show pending until payment is confirmed, then success and a purchase history link. |
| Buyer dashboard | canvas | Surface purchase history, gallery, plan usage and profile. Show numeric usage alongside the progress bar. |
| Artist dashboard | canvas | Primary Add artwork action, surface listings and sales history. Use subtle upload drop zone with outline border. |
| Admin dashboard | canvas | Surface metrics, charts, role controls and transaction tables. Confirm role changes and destructive moderation in dialogs. |
| Footer | primary | Use on-primary for wordmark, copyright, quick links and social icons. Underline links. Use a surface field for the newsletter placeholder and label its unavailable state. Use an on-primary focus ring here. |
| 404 and runtime error | canvas | Simple illustration, ink heading, muted explanation and primary Home or Retry action. |

If the hero uses a carousel, include labeled previous, next and pause controls outside the artwork. Do not move focus on slide changes.

## 6. Forms, navigation and overlays

- Fields use surface, ink text, muted placeholder and a 1 px outline border. Use 44 px minimum height. Place labels above fields and keep help text visible. On focus use a primary border and focus ring.
- Invalid fields add a danger border, an error icon and a specific danger message linked via aria-describedby. Preserve entered values. Use a labeled password visibility toggle and show requirements before submission.
- Checkboxes and radios use outline when empty and on-primary over primary when checked. Role choices include a checkmark. Never offer admin during signup.
- Dropdowns use surface, line separators, subtle hover and selected with a check for the active item. Mobile drawers and dashboard navigation follow the same rules.
- Dashboard pages use the full available width. A 240 px surface sidebar collapses to a drawer below 1024 px. Use selected and a primary leading bar for the active route.
- Dialogs use surface, 24 px padding, a maximum width of 480 px and a black backdrop at 48% opacity. Name the affected item, explain the effect, focus Cancel first for deletion, trap focus and return it to the trigger on close.
- Tooltips use ink with canvas text. Only use them for supplementary information.

## 7. Tables, charts and feedback

Tables use subtle headers, surface rows, line separators and a subtle hover. Right-align currency, left-align names and use tabular figures. On phones use stacked labeled rows or a scrollable table with sticky identifiers. Keep row actions visible without hover.

Use primary for sales, accent for the comparison period and info for a third series. Use focus and warning for additional categories. Use visible labels, marker shapes, dashed lines or patterns and a table alternative. Show units, date range and exact values. Use muted axes and line gridlines.

| State | Foreground / background | Required cue |
|---|---|---|
| Verified, paid, saved | success / success-soft | Check and confirmation |
| Pending, expiring, quota nearly reached | warning / warning-soft | Clock or alert and next step |
| Failed, rejected, upload error | danger / danger-soft | Error icon, reason and recovery |
| Verification sent, processing | info / info-soft | Information icon and instruction |
| Empty results | muted / canvas | Explain the empty state and offer Clear filters |
| Loading | subtle blocks on surface | Match final layout, mark busy, announce once |

Use a centered primary spinner during full-page transitions. Place toasts at the top right on desktop and below the mobile header. Announce status updates politely. Keep critical errors inline until resolved. Never communicate a payment result with a toast alone.

## 8. Implementation reference

Paste these project variables into the global stylesheet. Set the theme attribute on the root element so menus and dialogs inherit the same variables.

```css
:root {
  color-scheme: light;
  --ah-canvas: #F8F6F1;
  --ah-surface: #FFFFFF;
  --ah-subtle: #EFECE4;
  --ah-ink: #212820;
  --ah-muted: #535F57;
  --ah-line: #DDDDD4;
  --ah-outline: #778078;
  --ah-primary: #155546;
  --ah-hover: #104438;
  --ah-pressed: #0A352B;
  --ah-on-primary: #FFFFFF;
  --ah-selected: #DDEFE6;
  --ah-accent: #994327;
  --ah-accent-soft: #FAE7DB;
  --ah-focus: #5942BA;
  --ah-success: #19603B;
  --ah-success-soft: #E3F4E7;
  --ah-warning: #794900;
  --ah-warning-soft: #FFF1CF;
  --ah-danger: #A32934;
  --ah-danger-soft: #FCE7E9;
  --ah-danger-hover: #841D29;
  --ah-on-danger: #FFFFFF;
  --ah-info: #21558B;
  --ah-info-soft: #E6F1FE;
}

[data-theme="dark"] {
  color-scheme: dark;
  --ah-canvas: #151916;
  --ah-surface: #202622;
  --ah-subtle: #2B332E;
  --ah-ink: #F7F5EF;
  --ah-muted: #B9C5BC;
  --ah-line: #404B44;
  --ah-outline: #8C9A91;
  --ah-primary: #92DFC3;
  --ah-hover: #AEF0D7;
  --ah-pressed: #73CFAF;
  --ah-on-primary: #10281F;
  --ah-selected: #243F35;
  --ah-accent: #FFB799;
  --ah-accent-soft: #472D24;
  --ah-focus: #C4B6FF;
  --ah-success: #9DE5B2;
  --ah-success-soft: #1C392A;
  --ah-warning: #FFCE80;
  --ah-warning-soft: #423319;
  --ah-danger: #FFA7AF;
  --ah-danger-soft: #47252C;
  --ah-danger-hover: #FFC2C7;
  --ah-on-danger: #350E14;
  --ah-info: #A9D3FF;
  --ah-info-soft: #23384E;
}

body {
  background: var(--ah-canvas);
  color: var(--ah-ink);
}

:focus-visible {
  outline: 3px solid var(--ah-focus);
  outline-offset: 3px;
}
```

Map HeroUI background, foreground, content, divider, primary and focus roles to canvas, ink, surface, line, primary and focus respectively. Pair primary with on-primary. Use shared TypeScript wrappers for buttons, fields, badges, artwork cards and dialogs. Use Tailwind utilities for layout and spacing. Keep color choices in the theme and shared variants. If using next-themes, persist the selected mode and apply it before paint.

## 9. Contrast and release checks

Calculated minimum contrast ratios for solid colors, rounded to two decimals. Check normal text against 4.5:1 and essential control boundaries and focus indicators against 3:1. Decorative line is only for separators.

| Foreground | Backgrounds tested | Light | Dark |
|---|---|---:|---:|
| ink | canvas, surface, subtle | 12.81 | 11.92 |
| muted | canvas, surface, subtle | 5.66 | 7.29 |
| focus | canvas, surface, subtle | 6.11 | 7.11 |
| outline | canvas, surface, subtle | 3.46 | 4.42 |
| accent | canvas, surface, subtle | 5.58 | 7.73 |
| danger | canvas, surface, subtle | 6.08 | 7.05 |
| primary | selected, canvas, surface, subtle | 7.26 | 7.38 |
| on-primary | primary, hover, pressed | 8.68 | 8.38 |
| on-danger | danger, danger-hover | 7.18 | 9.31 |
| accent | accent-soft | 5.50 | 7.48 |
| success | success-soft | 6.61 | 8.56 |
| warning | warning-soft | 6.77 | 8.37 |
| danger | danger-soft | 6.07 | 7.27 |
| info | info-soft | 6.71 | 7.70 |

- [ ] Inspect every button state, field error, badge, menu and dialog in both modes.
- [ ] Test the gallery at 320, 390, 768, 1024 and 1440 px with portrait, landscape, very bright and very dark artwork.
- [ ] Verify keyboard navigation, focus return, reduced motion, screen reader announcements and 200% zoom.
- [ ] Check long titles, missing images, empty collections, slow loading, expired verification links and failed payments.
- [ ] Recheck contrast in the rendered client after HeroUI styles, overlays and hover states are applied.

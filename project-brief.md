# Project Brief: "Pizza Yummy" — Build-Your-Own-Pizza Landing Page

> **How to use this file:** Paste this whole document into your AI coding assistant (or hand it to a developer) as the spec. It describes what to build, how it should feel, and what counts as "done".

---

## 1. Goal

Build a single, playful **landing page** for a pizza shop called **Pizza Yummy**. The centerpiece is an interactive **mini-game** where visitors build their own pizza by **dragging ingredients onto a pizza base**. When they're happy, they review their creation, confirm it, and **place an order**.

The page should feel fun, tactile, and appetizing. It should work as marketing and as an ordering tool.

**Primary success metric:** a visitor goes from landing to a confirmed order in under 2 minutes, and enjoys doing it.

---

## 2. Tech Stack & Constraints

- **Framework:** React 18 + TypeScript + Vite (or plain HTML/CSS/JS if you want zero build tooling; pick one and stay with it).
- **Styling:** Tailwind CSS (or CSS Modules). Use CSS custom properties for the color palette.
- **Drag and drop:** Pointer Events (`pointerdown` / `pointermove` / `pointerup`) so mouse, touch, and pen all work the same way. Don't use the HTML5 Drag-and-Drop API, because it handles touch badly. A library such as `@dnd-kit/core` is fine as long as touch works.
- **Animation:** Framer Motion (React) or CSS transitions plus the Web Animations API.
- **Graphics:** SVG for the pizza base and ingredients (crisp at any size, easy to recolor). No external image hosting; ship assets locally in `/public/assets` or inline them.
- **State:** React state plus a reducer (`usePizzaBuilder`). No backend is required. Order submission is mocked (see §9).
- **Persistence:** Save the in-progress pizza to `localStorage` so a refresh doesn't wipe it. Wrap every access in try/catch.
- **No login or accounts.**
- **Performance budget:** Lighthouse Performance ≥ 90 and Accessibility ≥ 95 on mobile. Initial JS under 200 KB gzipped.

---

## 3. Page Structure (top to bottom)

### 3.1 Sticky Header
- Logo/wordmark "Pizza Yummy" on the left.
- Nav links: *Build Your Pizza*, *How It Works*, *Menu Favorites*, *Contact*. Each smooth-scrolls to its section.
- A **cart pill** on the right showing the current price (for example "🛒 $14.50"). It animates (a small bounce) whenever the price changes.
- On mobile, the nav collapses into a hamburger menu.

### 3.2 Hero Section
- Big headline: **"Your Pizza. Your Rules."**
- Subheadline: "Drag, drop, and stack your favorite toppings, then we'll bake it fresh and deliver it hot."
- Primary CTA button: **"Start Building 🍕"**. It scrolls to the builder.
- Secondary CTA: "See Popular Combos". It scrolls to favorites.
- Visual: an animated pizza slowly rotating, with a few toppings dropping onto it in a loop.
- Small trust row: "⭐ 4.9 rating · 🔥 Wood-fired · 🚚 30-min delivery".

### 3.3 How It Works (3 steps)
Three cards with icons and short copy:
1. **Pick your base**: size, crust, and sauce.
2. **Drag on toppings**: as many as you like.
3. **Confirm and order**: we bake it, you eat it.

### 3.4 The Pizza Builder (main feature, see §4)

### 3.5 Popular Combos / Menu Favorites
- 4–6 preset pizza cards (Margherita, Pepperoni Classic, BBQ Chicken, Veggie Garden, Hawaiian, Meat Lovers).
- Each card has a "Load into builder" button. It scrolls up and animates those toppings onto the pizza, which the user can then edit.

### 3.6 Testimonials
- 3 short customer quotes with avatar initials and star ratings. Use clearly fictional names.

### 3.7 Footer
- Address placeholder, opening hours, social icons, and the copyright line.

---

## 4. The Pizza Builder (Mini-Game), Detailed Spec

### 4.1 Layout
- **Desktop (≥ 1024px):** three columns.
  - **Left:** the *Ingredient Tray*, a scrollable grid of draggable ingredient tiles grouped by category.
  - **Center:** the *Pizza Canvas*, a large circular pizza (about 480–560px) on a wooden board or pizza peel.
  - **Right:** the *Order Summary* panel, with a live list of choices, prices, and the total.
- **Tablet:** pizza on top, tray and summary side by side below.
- **Mobile (< 768px):** pizza on top (filling about 90vw), the ingredient tray as a **horizontally scrolling strip** fixed at the bottom of the builder, and the summary in a collapsible bottom sheet ("View order · $14.50 ▲").

### 4.2 Step 1: Base Setup (before toppings)
Show this as a compact step bar above the pizza, editable at any time:
- **Size:** Small 10" ($8), Medium 12" ($11), Large 14" ($14). The pizza visually scales when the size changes.
- **Crust:** Classic, Thin (+$0), Stuffed Cheese (+$2), Gluten-Free (+$2.50). The crust rim's look changes.
- **Sauce:** Tomato, BBQ, White Garlic, Pesto, No Sauce. The sauce layer's color changes with a smooth "spread" animation.
- **Cheese level:** None / Light / Regular / Extra (+$1.50). Changes cheese layer opacity and coverage.

### 4.3 Step 2: Ingredients (drag-and-drop)

**Ingredient catalog** (each has an SVG icon, a name, a price, and a category):

| Category   | Ingredient       | Price |
|------------|------------------|-------|
| Meats      | Pepperoni        | $1.50 |
| Meats      | Italian Sausage  | $1.50 |
| Meats      | Ham              | $1.25 |
| Meats      | Bacon            | $1.75 |
| Meats      | Grilled Chicken  | $1.75 |
| Veggies    | Mushrooms        | $1.00 |
| Veggies    | Green Peppers    | $0.75 |
| Veggies    | Red Onion        | $0.75 |
| Veggies    | Black Olives     | $1.00 |
| Veggies    | Tomato Slices    | $0.75 |
| Veggies    | Jalapeños        | $0.75 |
| Veggies    | Spinach          | $1.00 |
| Veggies    | Sweet Corn       | $0.75 |
| Fruit      | Pineapple        | $1.00 |
| Cheese     | Extra Mozzarella | $1.50 |
| Cheese     | Parmesan         | $1.25 |
| Cheese     | Feta             | $1.25 |
| Finishing  | Fresh Basil      | $0.50 |
| Finishing  | Chili Flakes     | $0.25 |
| Finishing  | Oregano          | $0.25 |

**Drag mechanics:**
- The user **presses and drags** an ingredient tile from the tray. A "ghost" copy of the ingredient follows the pointer, slightly enlarged with a soft drop shadow, as if it's being lifted.
- While the ghost is **over the pizza**, the pizza shows a subtle glow or ring to signal a valid drop zone.
- When the ghost is **outside the pizza**, it shows reduced opacity and a small "✕" hint.
- **Drop on pizza:** the ingredient "scatters" onto the pizza as several pieces (for example 6–10 pepperoni slices, a sprinkle of olives) placed around the drop point with randomized positions, rotations, and slight scale variation. Each piece animates in with a small bounce, as if it fell onto the pizza.
  - Pieces must stay **within the pizza's sauce area** (clamp positions inside the inner circle and keep them off the crust rim).
  - Use a seeded or Poisson-disc style distribution so pieces don't stack unnaturally.
- **Drop outside pizza:** the ghost animates back to its tray tile and nothing is added.
- **Dropping the same ingredient again** adds another *portion* ("Pepperoni ×2"), adds more pieces, and charges again. Cap it at **3 portions per ingredient** and **10 distinct ingredients per pizza**. Show a friendly toast when a limit is reached ("Whoa, that's a lot of pepperoni! Max 3 portions.").
- **Moving placed pieces:** the user can drag individual pieces already on the pizza to reposition them. They stay clamped inside the pizza.
- **Removing:**
  - Drag a placed piece **off the pizza** to remove the whole portion it belongs to, with a "poof" animation. A trash zone appears near the pizza while dragging a placed piece.
  - Or click the "−" / "✕" next to the ingredient in the Order Summary.
- **Layering order** (bottom to top): crust → sauce → cheese → meats → veggies/fruit → extra cheeses → finishing herbs. New pieces render in the correct layer no matter when they were dropped.

**Accessibility alternative to dragging (required):**
- Every tray tile is a focusable `<button>`. Pressing **Enter/Space** or **tapping** without dragging adds one portion, scattered evenly across the pizza.
- Placed portions are listed in the summary with keyboard-accessible remove buttons.
- Announce changes through an `aria-live="polite"` region ("Added mushrooms. Total $13.25.").

### 4.4 Game Feel & Delight ("mini-game" layer)
- **Sound effects** (optional, **off by default**, with a mute toggle): soft "plop" on drop, "whoosh" on remove, "ding" on order.
- **Haptics:** `navigator.vibrate(10)` on drop for supported mobile devices.
- **Combo badges:** detect fun combinations and show a playful badge with confetti:
  - Pepperoni + Mushrooms + Olives → "🏆 Classic Combo!"
  - Ham + Pineapple → "🌴 Aloha Mode!"
  - Jalapeños + Chili Flakes → "🔥 Fire Starter!"
  - 5+ veggies and no meat → "🥬 Garden Hero!"
  - 4+ meats → "🥩 Carnivore!"
- **Pizza name generator:** auto-generates a fun name based on toppings ("The Spicy Garden Inferno"). The user can edit it.
- **Undo / Redo** buttons (Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z), plus **"Clear pizza"** with a confirm step.
- **"Surprise Me 🎲"** button: randomly applies 3–5 compatible toppings with a staggered drop animation.
- **Progress hint:** an empty pizza shows a dashed outline and the text "Drag toppings here!" with a hand-pointer animation the first time (shown once, remembered in localStorage).
- Respect **`prefers-reduced-motion`**: replace bounces and confetti with simple fades.

### 4.5 Live Order Summary Panel
- Pizza name (editable).
- Size, crust, sauce, and cheese lines with prices.
- A list of toppings with portion count, line price, and +/− controls.
- **Quantity** selector (1–10 pizzas).
- Subtotal, a delivery fee ($2.99, free over $30), and the **Total**, which animates (count-up) when it changes.
- Primary button: **"Review & Order →"**. It's disabled until a size is picked (default: Medium, so it's enabled right away).

---

## 5. Step 3: Review & Confirm

Clicking "Review & Order" opens a **full-screen modal (mobile) / centered dialog (desktop)** with:

1. **Pizza preview:** a static render of the user's exact pizza, plus a fun "into the oven" idle animation.
2. **Order recap:** every line item, the quantity, and the totals. Each section has an "Edit" link that closes the dialog and focuses that part of the builder.
3. **Delivery details form:**
   - Full name (required)
   - Phone (required, basic format validation)
   - Delivery address (required) + optional apartment/notes
   - Delivery or Pickup toggle (pickup hides the address fields and removes the delivery fee)
   - Preferred time: "ASAP" or a time slot dropdown (30-min slots for the next 3 hours)
4. **Payment method (UI only, no real processing):** Cash on Delivery / Card on Delivery. **Don't build card-number inputs.** Real payment integration is out of scope (see §9).
5. **Final CTA:** **"Confirm & Place Order"**, a large button showing the total ("Place Order · $17.49").

**Validation:** inline, friendly error messages under fields when they lose focus and when the form is submitted. Focus moves to the first invalid field. The button shows a loading spinner while submitting.

---

## 6. Step 4: Order Confirmation

After a successful (mocked) submit:
- Show a **celebration screen**: confetti burst, the pizza sliding into an animated oven, then a delivery-scooter animation.
- Headline: **"Order placed! 🎉"**, with a generated order number (for example `PY-4827`).
- Estimated delivery time ("Arriving around 7:45 PM").
- A simple **status tracker** that advances visually over time on a timer: *Received → In the Oven → Out for Delivery → Delivered*.
- Order recap (collapsed by default).
- Buttons: **"Build Another Pizza"** (resets the builder) and **"Share My Pizza"** (Web Share API, falling back to copying a link that encodes the toppings in the URL hash so the pizza can be rebuilt).
- Clear the saved in-progress pizza from localStorage after a successful order.

---

## 7. Visual Design

- **Mood:** warm, playful, appetizing, slightly retro Italian pizzeria with a modern, clean layout.
- **Palette (CSS variables):**
  - `--tomato: #E63B2E` (primary / CTAs)
  - `--basil: #2F8F46` (success / accents)
  - `--cheese: #FFC94A` (highlights)
  - `--crust: #D9A066`
  - `--dough: #FFF4E0` (page background)
  - `--charcoal: #2B2118` (text)
  - `--wood: #8B5A2B` (board under the pizza)
- **Dark mode:** support `prefers-color-scheme: dark` with a warm dark brown background (`#1E1510`) and the same accent colors. The pizza stays the same.
- **Typography:** a chunky, friendly display font for headings (for example *Fredoka* or *Baloo 2*) and a clean sans for body text (for example *Inter* or *Nunito*). Load from Google Fonts with `font-display: swap`.
- **Shapes:** rounded corners (16–24px), soft shadows, pill-shaped buttons.
- **Pizza rendering:** layered SVG. A crust ring with subtle texture or noise, a sauce disc slightly smaller than the crust with an irregular edge, a cheese layer with blobby patches, and toppings as separate SVG groups.
- **Micro-interactions:** buttons press down 2px on click. Tray tiles wiggle slightly on hover. The cart pill bounces when the price changes.

---

## 8. Data Model (suggested)

```ts
type Size = 'S' | 'M' | 'L';
type Crust = 'classic' | 'thin' | 'stuffed' | 'gluten-free';
type Sauce = 'tomato' | 'bbq' | 'white-garlic' | 'pesto' | 'none';
type CheeseLevel = 'none' | 'light' | 'regular' | 'extra';

interface Ingredient {
  id: string;            // 'pepperoni'
  name: string;          // 'Pepperoni'
  category: 'meats' | 'veggies' | 'fruit' | 'cheese' | 'finishing';
  price: number;         // per portion
  piecesPerPortion: number; // e.g. 8
  layer: number;         // render order
  icon: string;          // SVG component / path
}

interface PlacedPiece {
  id: string;            // unique
  ingredientId: string;
  portionId: string;     // groups pieces from one drop
  x: number;             // normalized -1..1 relative to pizza center
  y: number;
  rotation: number;      // degrees
  scale: number;         // 0.85..1.15
}

interface PizzaState {
  name: string;
  size: Size;
  crust: Crust;
  sauce: Sauce;
  cheese: CheeseLevel;
  pieces: PlacedPiece[];
  quantity: number;
}

interface OrderPayload {
  pizza: PizzaState;
  customer: { name: string; phone: string; address?: string; notes?: string };
  fulfillment: 'delivery' | 'pickup';
  time: 'asap' | string;
  payment: 'cash' | 'card-on-delivery';
  totals: { subtotal: number; delivery: number; total: number };
}
```

- Store piece positions **normalized** (−1..1), not in pixels, so the pizza can resize responsively without breaking the layout.
- Price calculation must be a **pure function** `calculateTotals(state)` with unit tests.

---

## 9. Order Submission (mocked)

- Implement `submitOrder(payload: OrderPayload): Promise<{ orderId: string; etaMinutes: number }>` in `src/api/order.ts`.
- For now it simulates network latency (800–1500ms) and resolves with a random order ID. It fails 1 in 20 times so the error state can be tested.
- On failure, show a friendly error inside the dialog ("Our oven hiccupped, please try again") with a retry button. Keep all form data.
- Write it so it can later be swapped for a real `fetch('/api/orders', …)` call. Leave a clear `TODO` comment.
- **Out of scope:** real payments, authentication, admin dashboard, real delivery tracking.

---

## 10. Accessibility Requirements

- Every interaction is possible **with a keyboard alone** and **without dragging** (see §4.3).
- Visible focus rings on all interactive elements.
- The dialog traps focus, closes on `Esc`, and returns focus to the trigger.
- Color contrast ≥ 4.5:1 for text.
- The pizza SVG has `role="img"` and a dynamic `aria-label` ("Medium thin-crust pizza with tomato sauce, pepperoni ×2, mushrooms").
- All animations respect `prefers-reduced-motion`.
- Touch targets ≥ 44×44px.

---

## 11. Responsiveness & Browser Support

- Test at 360px, 390px, 768px, 1024px, 1440px widths. No horizontal page scroll at any width.
- While dragging on touch devices, prevent page scroll (`touch-action: none` on draggable items and the pizza) but keep normal scrolling everywhere else.
- Support the latest 2 versions of Chrome, Safari (iOS and macOS), Firefox, and Edge.

---

## 12. Suggested File Structure

```
pizza-yummy/
├── index.html
├── public/assets/            # SVG ingredients, sounds, favicon
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── data/ingredients.ts   # catalog + prices + presets
│   ├── state/usePizzaBuilder.ts  # reducer, undo/redo, persistence
│   ├── lib/pricing.ts        # calculateTotals (pure, tested)
│   ├── lib/scatter.ts        # piece placement / clamping
│   ├── lib/combos.ts         # combo badge detection + name generator
│   ├── api/order.ts          # mocked submitOrder
│   ├── components/
│   │   ├── Header.tsx
│   │   ├── Hero.tsx
│   │   ├── HowItWorks.tsx
│   │   ├── builder/
│   │   │   ├── PizzaBuilder.tsx
│   │   │   ├── BaseOptions.tsx
│   │   │   ├── IngredientTray.tsx
│   │   │   ├── PizzaCanvas.tsx
│   │   │   ├── DragGhost.tsx
│   │   │   └── OrderSummary.tsx
│   │   ├── checkout/
│   │   │   ├── ReviewDialog.tsx
│   │   │   ├── DeliveryForm.tsx
│   │   │   └── Confirmation.tsx
│   │   ├── PopularCombos.tsx
│   │   ├── Testimonials.tsx
│   │   └── Footer.tsx
│   └── styles/
└── tests/
    ├── pricing.test.ts
    ├── scatter.test.ts
    └── builder.e2e.ts        # Playwright: drag, add, remove, order
```

---

## 13. Acceptance Criteria (Definition of Done)

- [ ] The landing page renders all sections in §3 and looks polished on mobile and desktop.
- [ ] The user can change size, crust, sauce, and cheese, and the pizza visual updates right away.
- [ ] The user can **drag** any ingredient from the tray onto the pizza with a mouse **and** on a touchscreen. Pieces scatter naturally and stay inside the sauce area.
- [ ] Dropping outside the pizza adds nothing and the ghost animates back.
- [ ] Placed pieces can be repositioned and removed (by dragging off the pizza or from the summary).
- [ ] Portion and ingredient limits are enforced with friendly toasts.
- [ ] Keyboard/tap-to-add works without dragging, and screen readers announce changes.
- [ ] The price updates live and correctly. `calculateTotals` has passing unit tests.
- [ ] Undo/redo, Clear, Surprise Me, combo badges, and the pizza name generator all work.
- [ ] A refresh restores the in-progress pizza.
- [ ] "Popular Combos" load correctly into the builder.
- [ ] The Review dialog shows an accurate recap, validates the form, and handles mocked success and failure.
- [ ] The confirmation screen shows the order number, ETA, and an animated status tracker. "Build Another" resets everything.
- [ ] Reduced-motion and dark mode are respected.
- [ ] Lighthouse mobile: Performance ≥ 90, Accessibility ≥ 95.
- [ ] A Playwright e2e test covers: pick size → drag 3 toppings → remove 1 → review → fill form → place order → see confirmation.

---

## 14. Nice-to-Haves (if time allows)

- Half-and-half pizza mode (toppings applied to the left or right half only).
- A "Bake it!" animation preview where the cheese bubbles and turns golden before checkout.
- Save favorite creations (localStorage) and reorder them in one click.
- Multiple different pizzas in one cart.
- i18n-ready copy (all strings in one `copy.ts` file).

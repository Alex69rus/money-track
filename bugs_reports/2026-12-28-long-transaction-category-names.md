# Long transaction category names — 2026-12-28

Scope covers category names in the Transactions list, filter panel, and transaction editor on a phone.

## BR-035 — Long category names overflow the transaction panel

Priority P2 (visible layout defect).

Evidence: user reported that long category names extended beyond the panel and enabled horizontal scrolling.

Browser reproduction at 390 × 844 showed a transaction row with a 611 px scroll width inside a 356 px row.

The local follow-up attachment `2026-12-28-maintenance-renovation-editor.jpg` shows the iPhone Telegram transaction editor in dark mode. The `Maintenance & Renovation` label extends past the category card, the category chevron is outside the visible card, and the editor shows a horizontal scrollbar. The original editor reproduced the screenshot in Chromium and WebKit at 393 × 852 with a scroll width of 413 px.

### Actual

Long category names can extend beyond their available width and introduce horizontal scrolling on a narrow screen.

### Expected

Category labels fit within their panels. The page and its scrollable panels stay within the phone's width, and category controls stay reachable.

### Reproduction

1. On a phone, open Transactions with a category that has a long name, including a name with no spaces.
2. View a transaction in that category, choose the category in Filters, and open the transaction editor.
3. Check the category label and whether the page or panel scrolls horizontally.

### Acceptance criteria

- Long category labels stay within the list row, filter panel, and editor without introducing horizontal scrolling.
- Category buttons remain reachable, and the category picker can still find and select a category by its full name.
- The `Maintenance & Renovation` editor example shows the category chevron inside the card and has no horizontal scroll in the form.

## BR-036 — Other free-form text can overflow its panel

Priority P2 (visible layout defect).

Evidence: follow-up request to check other surfaces with long or freely entered text. The scoped browser audit covers transaction tags, analytics details, and chat messages.

### Actual

Some compact labels use their full text width even in narrow rows. Text without spaces can also extend beyond a message bubble or a detail panel.

On a 375 × 667 viewport, an analytics tag with 1,000 characters caused the wrapped title to cover the viewport and left the first transaction's edit action unreachable in both themes.

### Expected

Compact labels fit beside their controls. Messages and other text meant to be read in full wrap inside their panels.

### Reproduction

1. View or select a transaction tag with a long, unbroken name on a phone.
2. Open analytics drilldowns for a long category name and a tag long enough to fill the screen when wrapped. Inspect the title and the first transaction's edit control.
3. Send a chat message containing a long token without spaces.

### Acceptance criteria

- Tags stay within their rows and can still be selected or removed.
- Long detail titles, messages, and error descriptions stay inside their panels.
- The fixed analytics header leaves transaction rows reachable even for a tag with hundreds of characters.
- Intentional scrolling within wide charts and tables remains available.

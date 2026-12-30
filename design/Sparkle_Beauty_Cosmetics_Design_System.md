# Sparkle Beauty & Cosmetics
## Permanent Design System & UI Standard

This document defines the visual direction and interface rules for the entire Sparkle Beauty & Cosmetics digital platform.

It applies, for Sparkle, the universal baseline in [`ALL_SYSTEMS.md`](../ALL_SYSTEMS.md) (adopted 2026-12-14). Where the two conflict, report it and ask Nicholas; open conflicts are listed in [`docs/ALL_SYSTEMS_AUDIT.md`](../docs/ALL_SYSTEMS_AUDIT.md).

Every future page, feature, dashboard, POS screen, customer account, mobile layout, product page, report, and AI feature should follow this design system unless Sparkle officially approves a redesign.

---

## 1. Brand Direction

The Sparkle platform should feel:

- Feminine
- Premium
- Modern
- Clean
- Elegant
- Easy to use
- Professional
- Beauty-focused
- Friendly, but not childish
- Commercial, but not cluttered

The design should never look like a generic AI-generated ecommerce template.

The goal is to create a recognizable Sparkle experience across customer, admin, POS, and mobile interfaces.

---

## 2. Core Brand Colors

### Primary
**Sparkle Pink / Magenta**

Used for:

- Main buttons
- Active navigation
- Important highlights
- Promotions
- Selected states
- Call-to-action areas
- Key charts and indicators

### Secondary
**Soft Pink / Blush**

Used for:

- Background sections
- Promotion cards
- Selected filters
- Loyalty areas
- Customer-focused sections

### Neutral
**White**

Used as the main content background to maintain clarity.

### Dark
**Charcoal / Deep Black**

Used for:

- Main text
- Important headings
- Navigation text
- Strong contrast areas

### Supporting Neutral
**Soft Gray**

Used for:

- Borders
- Secondary backgrounds
- Table separation
- Disabled controls
- Less important text

The Sparkle logo must remain unchanged and should always retain its original colors and proportions. The approved primary logo is `public/brand/sparkle-logo.svg` (a true vector with a transparent background, traced from the supplied picture and approved by Nicholas on 2026-12-27), used exactly as it is. One approved exception, the same design and proportions:
- `public/brand/sparkle-logo-dark.svg`: the approved vector with every shape white, for the charcoal shop footer only (Nicholas, 2026-12-31; it replaced the earlier white drawing of 2026-12-02).

---

## 3. Typography

Use modern, readable typography throughout the system.

### Headings
Use:

- Bold or Semi-Bold
- Strong hierarchy
- Clear spacing

### Body Text
Use:

- Regular weight
- High readability
- Comfortable spacing

### Important Information
Use:

- Medium or Semi-Bold
- Clear contrast

Avoid:

- Decorative fonts
- Thin unreadable text
- Excessive uppercase
- Too many font families

The entire platform should ideally use one primary font family with consistent weights.

Decision (Nicholas, 2026-12-25): the platform uses two: Universalis ADF Std Bold for headings and large figures, and Cantarell (Regular, Bold) for body text, labels and tables. No third font.

---

## 4. Layout Style

Use:

- Spacious layouts
- Clear sections
- Large readable content
- Rounded cards
- Soft borders
- Light shadows where necessary
- Strong visual hierarchy
- Consistent spacing
- Clear navigation
- Large product imagery

Avoid:

- Crowded dashboards
- Tiny text
- Too many cards on one screen
- Excessive gradients
- Random floating elements
- Over-decoration
- Heavy shadows
- Unnecessary backgrounds

---

## 5. Customer Website / Shopping Experience

The customer side should prioritize shopping and discovery.

### Main Navigation

Include:

- Home
- Shop
- Hair
- Wigs
- Braids
- Extensions
- Cosmetics
- Skincare
- Perfumes
- Accessories
- Offers
- Contact

### Customer Actions

Clearly show:

- Search
- Account
- Wishlist
- Cart
- Checkout
- Order Tracking
- WhatsApp / Help
- Customer Support

### Homepage Sections

Use selectable sections such as:

- [x] Hero banner
- [x] Featured products
- [x] New arrivals
- [x] Best sellers
- [x] Hair and wig categories
- [x] Cosmetics
- [x] Skincare
- [x] Perfumes
- [x] Special offers
- [x] Popular brands
- [x] Customer reviews
- [x] Loyalty promotion
- [x] Delivery information
- [x] Contact / WhatsApp support

Do not force all sections onto the homepage. They should be enabled based on business need.

---

## 6. Product Presentation

Every product should clearly display:

- [x] Product image
- [x] Product name
- [x] Category
- [x] Price
- [x] Discount if applicable
- [x] Stock availability
- [x] Rating/reviews
- [x] Color/shade/size where applicable
- [x] Add to cart
- [x] Buy now
- [x] Wishlist
- [x] Related products

Hair products should support:

- [x] Length
- [x] Color
- [x] Texture
- [x] Brand
- [x] Type
- [x] Style
- [x] Available quantity

---

## 7. Customer Dashboard

A signed-in customer should have a clean personal dashboard.

Include selectable modules:

- [x] My Orders
- [x] Track Order
- [x] Wishlist
- [x] Saved Addresses
- [x] Profile Information
- [x] Loyalty Points
- [x] Purchase History
- [x] Saved Products
- [x] Recommended Products
- [x] Promotions
- [x] Notifications
- [x] Support
- [x] Referral Rewards

This dashboard must look different from the admin area.

It should feel simple, friendly, and customer-focused.

---

## 8. Admin Dashboard

The admin interface should retain the Sparkle branding but become more operational and data-focused.

Main navigation may include:

- [x] Dashboard
- [x] Products
- [x] Categories
- [x] Inventory
- [x] Orders
- [x] Customers
- [x] Sales
- [x] POS
- [x] Wholesale
- [x] Retail
- [x] Promotions
- [x] Loyalty
- [x] Reports
- [x] Suggestions (rule-based, labelled as such; renamed from "AI Insights" on 2026-12-14 because no AI is involved. §13 applies once a real AI feature is built.)
- [x] Staff
- [x] Settings

The admin interface should prioritize clarity over decoration.

---

## 9. Admin Dashboard Home

The main dashboard may show:

- [x] Today's Sales
- [x] Total Orders
- [x] Customers
- [x] Low Stock
- [x] Best-Selling Products
- [x] Online vs In-Store Sales
- [x] Retail vs Wholesale Sales
- [x] Recent Orders
- [x] Sales Trend
- [x] Stock Alerts
- [x] Customer Growth
- [x] AI Recommendations

Charts should be simple, readable, and directly useful.

---

## 10. Customer Information / CRM

Customer details must be very visible and easy for administrators to use.

The customer profile should clearly show:

- [x] Full Name
- [x] Phone Number
- [x] Email Address
- [x] Delivery Address
- [x] Date Joined
- [x] Last Purchase
- [x] Total Orders
- [x] Total Spend
- [x] Loyalty Points
- [x] Purchase History
- [x] Preferred Products
- [x] Notes
- [x] Marketing Consent

Contact information must never be hidden in tiny text.

Primary contact details should appear near the top of the customer profile.

---

## 11. POS Design

The POS should feel fast and simple.

It should support:

- [x] Product search
- [x] Barcode scanning
- [x] Categories
- [x] Cart
- [x] Quantity adjustment
- [x] Discount
- [x] Customer selection
- [x] Walk-in customer
- [x] M-Pesa
- [x] Cash
- [x] Card
- [x] Receipt
- [x] Stock deduction
- [x] Retail pricing
- [x] Wholesale pricing

POS should use large touch-friendly controls.

The cashier should be able to complete a sale with minimal clicks.

---

## 12. Wholesale and Retail

The system should clearly distinguish:

### Retail

- Normal selling price
- Individual customers
- Smaller quantities

### Wholesale

- Wholesale price
- Bulk quantity
- Business/customer accounts
- Different pricing rules

Selectable functionality:

- [x] Retail price
- [x] Wholesale price
- [x] Minimum wholesale quantity
- [x] Customer pricing tier
- [x] Bulk discount
- [x] Special customer pricing

---

## 13. AI Features

AI should appear as an assistant, not as a replacement for the business owner.

Potential modules:

- [x] Low-stock predictions
- [x] Suggested reorder quantities
- [x] Fast-moving product alerts
- [x] Slow-moving product alerts
- [x] Sales forecasting
- [x] Customer buying patterns
- [x] Product recommendations
- [x] Promotion suggestions
- [x] Customer segmentation
- [x] Seasonal trends
- [x] Revenue forecasting

AI recommendations should always be presented clearly as suggestions.

Example:

> **AI Suggestion**  
> “Hair Extension X is selling faster than normal and may run out within 8 days. Consider restocking.”

---

## 14. Mobile Design

Every page must be responsive.

Mobile design should include:

- Large tap targets
- Clear navigation
- Minimal clutter
- Readable text
- Proper image sizing
- Mobile-friendly tables
- Bottom navigation where appropriate

### Customer Mobile Priorities

- [x] Shop
- [x] Search
- [x] Cart
- [x] Orders
- [x] Account

### Admin Mobile Priorities

- [x] Dashboard
- [x] Orders
- [x] Inventory
- [x] Customers
- [x] Alerts

---

## 15. Buttons and Actions

### Primary Button

Pink / Magenta

Used for:

- Buy Now
- Add Product
- Save
- Checkout
- Complete Sale

### Secondary Button

White or light background with pink border.

### Warning

Use amber/orange.

### Critical

Use red sparingly.

### Success

Use green only for confirmed success/status indicators.

Buttons should always clearly describe the action.

Avoid vague labels such as:

- Continue
- Proceed
- Do It

Prefer:

- Place Order
- Save Product
- Complete Sale
- Update Stock

---

## 16. Tables

Tables should be clean and readable.

Use:

- Clear headers
- Comfortable row height
- Search
- Filters
- Sorting
- Pagination
- Status badges
- Quick actions

Important columns should remain visible.

For customer records, phone and email should be easy to locate.

---

## 17. Cards

Cards should:

- Use subtle borders
- Have consistent radius
- Avoid excessive shadows
- Contain one clear purpose
- Use clear titles
- Keep content readable

Cards must not become decorative containers for unnecessary information.

---

## 18. Icons

Use one consistent icon family.

Icons should be:

- Simple
- Professional
- Easy to understand
- Consistent in size

Avoid:

- Random emoji in the production UI
- Cartoon icons
- Mixed icon styles
- AI-generated decorative symbols

---

## 19. Images

Use high-quality product photography.

Priority should be given to:

- Real products
- Real packaging
- Clean backgrounds
- Accurate colors
- Visible product details

Hair products should clearly show texture, length, style, and color.

Avoid generic AI-generated product images where real product photos are available.

---

## 20. Contact and Support

Customer-facing areas can show:

- [x] Phone
- [x] WhatsApp
- [x] Email
- [x] Store location
- [x] Opening hours
- [x] Delivery information

Admin screens should not display unnecessary “Call us for help” cards using the owner's own number.

Customer support information belongs primarily on the customer-facing side.

---

## 21. Design Consistency Rules

Every new feature must reuse:

- Existing colors
- Typography
- Buttons
- Cards
- Tables
- Navigation
- Spacing
- Status badges
- Forms
- Modal patterns

Do not create a new design language for each module.

POS, ecommerce, CRM, inventory, customer dashboard, reports, and AI must all feel like parts of one Sparkle platform.

---

## 22. Permanent Design Principle

Before creating any new page, ask:

1. Does this look like Sparkle?
2. Is the content clear?
3. Is the most important information visible first?
4. Can a non-technical person understand it?
5. Is it easy to use on mobile?
6. Does it reuse existing Sparkle components?
7. Is anything unnecessarily decorative?
8. Can the user complete the task quickly?

If the answer to any important question is no, redesign the screen before implementation.

---

## Final Design Direction

The Sparkle platform should feel like a **premium modern beauty retail platform combined with a powerful business management system**.

Customers should experience a beautiful, simple shopping environment.

Management should experience a clear, fast, data-driven workspace.

The visual identity must remain consistent across:

**Website + Customer Account + Mobile + Admin Dashboard + CRM + Inventory + POS + Wholesale + Retail + Reports + AI Insights.**

This design system is the baseline for all future Sparkle Beauty & Cosmetics development.

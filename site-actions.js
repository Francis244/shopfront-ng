// Shopfront NG demo shop — site actions (draft scaffold, 29 Dec 2026).
// These page operations are registered with the browser runtime and offered
// to agents as website_* tools (see agent-manifest.json actions.agentTools).
// Demo only: fictional shop, sample prices, no payment, no real order sent.

export const SHOP = {
  name: "Ada's Phone Accessories (demo shop)",
  city: "Enugu, Nigeria",
  hours: "Monday to Saturday, 8:00am to 8:00pm WAT",
  currency: "NGN",
  deliveryAreas: [
    { area: "Trans-Ekulu", fee: 1000, eta: "same day" },
    { area: "Independence Layout", fee: 1200, eta: "same day" },
    { area: "New Haven", fee: 1000, eta: "same day" },
    { area: "Nsukka", fee: 2500, eta: "next day" },
  ],
  cannotDo: ["sell phones", "discount codes", "delivery outside listed areas", "collect payment online"],
};

export const PRODUCTS = [
  { id: "charger-25w", name: "25W Fast Charger (USB-C)", price: 6500, stock: 14, tags: ["charger", "fast", "samsung", "usb-c"] },
  { id: "charger-65w", name: "65W GaN Fast Charger", price: 14500, stock: 6, tags: ["charger", "fast", "laptop", "usb-c"] },
  { id: "cable-usbc", name: "Braided USB-C Cable 1.5m", price: 3000, stock: 40, tags: ["cable", "usb-c"] },
  { id: "powerbank-20k", name: "20000mAh Power Bank", price: 18500, stock: 9, tags: ["power bank", "battery"] },
  { id: "powerbank-10k", name: "10000mAh Power Bank", price: 11000, stock: 12, tags: ["power bank", "battery"] },
  { id: "earbuds", name: "Wireless Earbuds with Case", price: 9500, stock: 18, tags: ["earbuds", "audio", "bluetooth"] },
  { id: "case-clear", name: "Clear Shockproof Phone Case", price: 4000, stock: 25, tags: ["case", "cover"] },
  { id: "screen-guard", name: "Tempered Glass Screen Guard", price: 2500, stock: 30, tags: ["screen", "glass", "guard"] },
];

const cart = new Map(); // product id -> quantity
let orderCount = 0;

function cartLines() {
  return [...cart.entries()].map(([id, qty]) => {
    const p = PRODUCTS.find((x) => x.id === id);
    return { id, name: p.name, price: p.price, qty, lineTotal: p.price * qty };
  });
}
function cartTotal() {
  return cartLines().reduce((sum, l) => sum + l.lineTotal, 0);
}

// effect: read
export function get_shop_state() {
  return { shop: SHOP, products: PRODUCTS, cart: cartLines(), cartTotal: cartTotal() };
}

// effect: read
export function search_products({ query = "", maxPrice = null } = {}) {
  const q = String(query).toLowerCase();
  const results = PRODUCTS.filter(
    (p) =>
      (q === "" || p.name.toLowerCase().includes(q) || p.tags.some((t) => q.includes(t) || t.includes(q))) &&
      (maxPrice === null || p.price <= Number(maxPrice))
  );
  return { results, currency: "NGN" };
}

// effect: write (undoable)
export function add_to_cart({ productId, qty = 1 } = {}) {
  const p = PRODUCTS.find((x) => x.id === productId);
  if (!p) return { ok: false, error: `Unknown product: ${productId}` };
  const next = (cart.get(productId) || 0) + Math.max(1, Number(qty) || 1);
  if (next > p.stock) return { ok: false, error: `Only ${p.stock} in stock for ${p.name}` };
  cart.set(productId, next);
  return { ok: true, cart: cartLines(), cartTotal: cartTotal() };
}

// effect: write (undoable)
export function set_cart_quantities({ items = [] } = {}) {
  for (const { productId, qty } of items) {
    const p = PRODUCTS.find((x) => x.id === productId);
    if (!p) return { ok: false, error: `Unknown product: ${productId}` };
    if (Number(qty) <= 0) cart.delete(productId);
    else if (Number(qty) > p.stock) return { ok: false, error: `Only ${p.stock} in stock for ${p.name}` };
    else cart.set(productId, Number(qty));
  }
  return { ok: true, cart: cartLines(), cartTotal: cartTotal() };
}

// effect: irreversible — runtime/page MUST ask visitor to confirm before running.
// Demo only: creates an order code and a WhatsApp-ready message; sends nothing.
export function place_demo_order({ customerName = "", deliveryArea = "" } = {}) {
  const lines = cartLines();
  if (lines.length === 0) return { ok: false, error: "Cart is empty" };
  const zone = SHOP.deliveryAreas.find((z) => z.area.toLowerCase() === String(deliveryArea).toLowerCase());
  if (!customerName) return { ok: false, error: "Customer name is required" };
  if (!zone) return { ok: false, error: `Delivery area not listed: ${deliveryArea}` };
  orderCount += 1;
  const code = `SHOPFRONT-DEMO-${String(orderCount).padStart(4, "0")}`;
  const total = cartTotal() + zone.fee;
  const whatsappMessage =
    `Hello ${SHOP.name}, I am ${customerName}. I want to order: ` +
    lines.map((l) => `${l.qty} x ${l.name}`).join(", ") +
    `. Delivery to ${zone.area}. Total with delivery: NGN ${total}. Order code: ${code}.`;
  cart.clear();
  return { ok: true, orderCode: code, items: lines, delivery: zone, total, currency: "NGN", whatsappMessage, note: "Demo order only. No payment collected, nothing sent." };
}

export const ACTIONS = {
  get_shop_state: { effect: "read", handler: get_shop_state },
  search_products: { effect: "read", handler: search_products },
  add_to_cart: { effect: "write", handler: add_to_cart },
  set_cart_quantities: { effect: "write", handler: set_cart_quantities },
  place_demo_order: { effect: "irreversible", handler: place_demo_order },
};

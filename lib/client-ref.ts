/**
 * A random, collision-safe reference for one sale or checkout (orders.client_ref). Sending it with
 * every attempt lets the database return the order it already made instead of making a second one:
 * the till's offline sales (pos_complete_sale) and online checkout (place_order) both use it.
 */
export const newClientRef = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

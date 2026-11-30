"use strict";

function calculateL3(l1, l2) {
  if (!Number.isFinite(l1) || !Number.isFinite(l2)) {
    throw new TypeError("L1 та L2 мають бути скінченними числами.");
  }
  if (l1 > l2) {
    return { L3: l1 ** 2 * l2, formula: "L1 > L2 ⇒ L3 = L1² × L2" };
  }
  if (l1 < l2) {
    return { L3: l1 * l2 ** 2, formula: "L1 < L2 ⇒ L3 = L1 × L2²" };
  }
  return { L3: l1 ** 3, formula: "L1 = L2 ⇒ L3 = L1³" };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { calculateL3 };
}

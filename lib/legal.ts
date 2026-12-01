/**
 * Details used by the privacy policy, terms and support pages. The bracketed
 * values are placeholders: fill them in before the pages go live or the app
 * goes to App Review (Apple rejects placeholder content). Have a lawyer review
 * the pages.
 */
export const LEGAL = {
  /** The legal entity (or person) that runs Action, as on the App Store. */
  company: "[Company legal name]",
  /** Where people reach a human, for support, privacy and reports. */
  email: "[support@your-domain]",
  /** US state whose law governs the terms. */
  state: "[State]",
  /** Date the current versions take effect. */
  effective: "[Effective date]",
  /** Minimum age to use Action. */
  minAge: 18,
} as const;

/** True while any placeholder above is still unfilled. */
export const LEGAL_HAS_PLACEHOLDERS = Object.values(LEGAL).some(
  (v) => typeof v === "string" && v.startsWith("[")
);

/**
 * The house look for emails, as plain values (email clients ignore CSS
 * variables and most stylesheets): the light theme's colours from
 * `app/app.css`, a system font stack, flat buttons with a soft corner.
 */
export const EMAIL = {
  rush: "#e5243b",
  rushDeep: "#b8172b",
  ink: "#0b0d12",
  ink2: "#2b2f38",
  ink3: "#5c6370",
  line: "#e4e6eb",
  paper: "#f6f5f2",
  card: "#ffffff",
  codeBg: "#fef2f4",
  /** WhatsApp's own green, only on "Share on WhatsApp". */
  whatsapp: "#1f8f4e",
  font: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  /**
   * The logo, always from the live site: an inbox fetches images itself
   * (Gmail through its proxy), so a local, staging or preview address
   * shows a broken picture. Links still go to the site that sent it.
   */
  logo: "https://driverush.ke/apple-touch-icon.png",
} as const;

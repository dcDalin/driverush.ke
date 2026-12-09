/**
 * What the account pages share in the browser and on the server: the code's
 * length and the password rule's words. The calls themselves run in the pages' server actions
 * (`~/database/auth/sign-in`, owner 2026-12-04).
 */
export const CODE_LENGTH = 6;

export const PASSWORD_RULE = "At least 8 characters, with letters and numbers.";

export { EMAIL_NOT_CONFIRMED } from "~/database/auth/sign-in";

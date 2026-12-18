// Scripts and Node-only code.
import globals from "globals";
import tseslint from "typescript-eslint";

import base from "./base.js";

export default tseslint.config(...base, {
  files: ["**/*.{js,mjs,cjs,ts,mts}"],
  languageOptions: {
    globals: { ...globals.node },
  },
  rules: {
    "@typescript-eslint/no-explicit-any": "warn",
  },
});

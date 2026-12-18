import react from "@workspace/eslint-config/react";
import tseslint from "typescript-eslint";

export default tseslint.config({ ignores: [".cloudflare/**"] }, ...react);

// The repo's own scripts. Each app and package lints itself (`turbo lint`).
import node from "@workspace/eslint-config/node";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["apps/**", "packages/**", "supabase/**", "docs/**"] },
  ...node,
);

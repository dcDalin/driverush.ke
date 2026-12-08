/** Supabase's Management API and Vercel's API, for setup and make-su. */
import { VERCEL } from "./project";

export const SUPABASE_API = "https://api.supabase.com/v1";
export const VERCEL_API = "https://api.vercel.com";

export async function call<T>(
  base: string,
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });
  const text = await response.text();
  if (!response.ok)
    throw Object.assign(
      new Error(
        `${init.method ?? "GET"} ${path}: ${response.status} ${text.slice(0, 300)}`,
      ),
      { status: response.status },
    );
  return (text ? JSON.parse(text) : null) as T;
}

export const supabaseApi =
  (token: string) =>
  <T>(path: string, init?: RequestInit) =>
    call<T>(SUPABASE_API, path, token, init);

export const vercelApi =
  (token: string) =>
  <T>(path: string, init?: RequestInit) =>
    call<T>(
      VERCEL_API,
      `${path}${path.includes("?") ? "&" : "?"}teamId=${VERCEL.orgId}`,
      token,
      init,
    );

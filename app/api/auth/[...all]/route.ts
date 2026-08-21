import { getAuth } from "@/lib/auth/config";

/**
 * Better Auth catch-all handler.
 *
 * Not using `toNextJsHandler(auth)` directly because the auth instance has to
 * be constructed inside the request (it closes over the D1 binding).
 */
async function handler(request: Request): Promise<Response> {
  return getAuth().handler(request);
}

export const GET = handler;
export const POST = handler;

// Auth always touches D1 and cookies; never let Next try to prerender it.
export const dynamic = "force-dynamic";

import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

const digest = (text: string) => createHash("sha256").update(text).digest();
const FAILED_DELAY_MS = 1000;

/**
 * Checks the main admin password, kept in the ADMIN_PASSWORD environment
 * variable. `configured: false` means it is not set up, so the app falls back
 * to the password saved in the browser.
 */
export async function POST(request: NextRequest) {
  // Vercel secrets cannot be renamed, so the spelling already saved there also works.
  const expected = process.env.ADMIN_PASSWORD || process.env.Admin_Password;
  if (!expected) return Response.json({ configured: false, ok: false });

  const body: unknown = await request.json().catch(() => null);
  const password = (body as { password?: unknown } | null)?.password;
  const ok = typeof password === "string" && timingSafeEqual(digest(password), digest(expected));
  if (!ok) await new Promise((resolve) => setTimeout(resolve, FAILED_DELAY_MS));
  return Response.json({ configured: true, ok });
}

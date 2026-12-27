import { NextResponse, type NextRequest } from "next/server";

export const SANDBOX_COOKIE = "sandbox";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Gives every visitor their own network, so nobody disturbs anyone else's. */
export function proxy(request: NextRequest) {
  if (UUID.test(request.cookies.get(SANDBOX_COOKIE)?.value ?? ""))
    return NextResponse.next();

  const id = crypto.randomUUID();
  // Set it on the request too, so this first page load can already use it.
  request.cookies.set(SANDBOX_COOKIE, id);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(SANDBOX_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: 14 * 24 * 60 * 60,
  });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};

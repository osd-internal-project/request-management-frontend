import { NextRequest, NextResponse } from "next/server";
import { appOrigin, isSecureOrigin } from "@/lib/auth/app-origin";
import { reconnectRedirect, UNREACHABLE } from "@/lib/auth/auth-redirects";
import {
  clearSessionCookies,
  setSessionCookies,
  type TokenResponse,
} from "@/lib/auth/auth-cookies";
import {
  BACKEND_PREFIX,
  REFRESH_COOKIE,
  USER_SERVICE_URL,
} from "@/lib/backend";
import { HOME_PATH, LOGOUT_PATH } from "@/lib/routes";

/**
 * AUTH-02 silent renewal.
 *
 * The backend has had `POST /auth/refresh` since S1 and nothing ever called
 * it, so an expired access token meant a trip back through Keycloak. This is
 * the only place the refresh token is spent: `SessionKeeper` posts here every
 * few minutes, and `proxy.ts` sends a navigation here when the access cookie
 * has lapsed but the refresh cookie has not.
 *
 * The proxy's `matcher` excludes `/api`, so a redirect to this route cannot
 * re-enter the proxy and loop.
 */
/**
 * What a renewal attempt established.
 *
 * `expired` and `unavailable` must stay apart. Only `expired` — the backend
 * answered 400/401, i.e. Keycloak refused the refresh token — means the session
 * is over. Everything else (the backend or Keycloak unreachable, a 5xx while a
 * pod restarts) says nothing about the session, and treating it as expiry used
 * to sign out every active user during each deploy.
 */
type Renewal =
  | { kind: "renewed"; tokens: TokenResponse }
  | { kind: "expired" }
  | { kind: "unavailable" };

async function renew(request: NextRequest): Promise<Renewal> {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return { kind: "expired" };

  let response: Response;
  try {
    response = await fetch(
      `${USER_SERVICE_URL}${BACKEND_PREFIX}/auth/refresh`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      },
    );
  } catch {
    return { kind: "unavailable" };
  }

  // `AuthService.handleKeycloakError` maps every answer Keycloak gave
  // (invalid_grant, session not active) to UNAUTHORIZED → 401, and "could not
  // reach Keycloak" to UNKNOWN → 500. 400 is the DTO rejecting a malformed
  // token — just as final.
  if (response.status === 401 || response.status === 400) {
    return { kind: "expired" };
  }
  if (!response.ok) return { kind: "unavailable" };

  try {
    return { kind: "renewed", tokens: (await response.json()) as TokenResponse };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Renewal for `SessionKeeper` and the 401 retry in `lib/api/client`. */
export async function POST(request: NextRequest) {
  const result = await renew(request);

  if (result.kind === "expired") {
    // The cookies have to go with the 401. Left in place, the proxy would keep
    // calling the browser authenticated and every navigation would land back
    // here for another refusal.
    return clearSessionCookies(
      NextResponse.json({ code: "SESSION_EXPIRED" }, { status: 401 }),
    );
  }

  if (result.kind === "unavailable") {
    // The cookies stay: the session may be perfectly alive, and the caller
    // retries. If the outage outlasts the cookies, their own expiry ends it.
    return NextResponse.json({ code: "AUTH_UNAVAILABLE" }, { status: 503 });
  }

  const response = NextResponse.json({
    ok: true,
    expires_in: result.tokens.expires_in,
  });
  setSessionCookies(response, result.tokens, isSecureOrigin(request));

  return response;
}

/**
 * Renewal for a navigation the proxy caught mid-flight.
 *
 * This is the leg that survives JavaScript being broken or blocked: the user
 * clicks a link, the proxy notices the access cookie is gone, and the browser
 * comes here and back without the page ever noticing.
 */
export async function GET(request: NextRequest) {
  const result = await renew(request);

  // Only a path of our own, never a URL an attacker put in the query string.
  // `//evil.com` starts with a slash and still resolves to another origin, so
  // a leading-slash test alone is not the check it looks like.
  const from = request.nextUrl.searchParams.get("from");
  const isLocalPath = Boolean(
    from && from.startsWith("/") && !from.startsWith("//"),
  );

  if (result.kind === "expired") {
    // Through logout, not straight to /login: the cookies must be cleared and
    // the Keycloak session ended, or the proxy bounces the browser back here.
    return NextResponse.redirect(
      new URL(`${LOGOUT_PATH}?reason=session_expired`, appOrigin(request)),
    );
  }

  if (result.kind === "unavailable") {
    // Not a logout: the reconnect page says the backend is not answering and
    // offers a retry. The refresh cookie is kept, so once the backend is back
    // the next navigation renews here as usual.
    return reconnectRedirect(request, UNREACHABLE, isLocalPath ? from : null);
  }

  const destination = isLocalPath ? from! : HOME_PATH;

  const response = NextResponse.redirect(new URL(destination, appOrigin(request)));
  setSessionCookies(response, result.tokens, isSecureOrigin(request));

  return response;
}

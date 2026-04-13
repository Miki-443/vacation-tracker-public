import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const APEX_HOST = "minimal-timeoff.online";
const WWW_HOST = `www.${APEX_HOST}`;
const MOBILE_HOST = `m.${APEX_HOST}`;
const MOBILE_USER_AGENT_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

const getHost = (request: NextRequest) => {
  const hostHeader = request.headers.get("host");
  if (!hostHeader) {
    return "";
  }

  return hostHeader.split(":")[0]?.toLowerCase() ?? "";
};

const isMobileRequest = (request: NextRequest) => {
  const userAgent = request.headers.get("user-agent") ?? "";
  return MOBILE_USER_AGENT_REGEX.test(userAgent);
};

export function middleware(request: NextRequest) {
  const host = getHost(request);
  const { pathname } = request.nextUrl;
  const mobileRequest = isMobileRequest(request);

  if (pathname !== "/") {
    return NextResponse.next();
  }

  if ((host === APEX_HOST || host === WWW_HOST) && mobileRequest) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.host = MOBILE_HOST;
    redirectUrl.port = "";
    return NextResponse.redirect(redirectUrl, 301);
  }

  if (host === WWW_HOST) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.host = APEX_HOST;
    redirectUrl.port = "";
    return NextResponse.redirect(redirectUrl, 301);
  }

  if (host === MOBILE_HOST && pathname === "/") {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = "/mobile";
    return NextResponse.rewrite(rewriteUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};

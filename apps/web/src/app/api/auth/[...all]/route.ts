import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { isAllowedAuthRoute } from "@/lib/auth-routes";

// Better Auth's HTTP routes, closed by default (#216, auth D-1): only the paths
// in lib/auth-routes.ts reach Better Auth. Every other path answers 404 with no
// body, the same answer Better Auth gives for a path it does not have.
const betterAuth = toNextJsHandler(auth);

function allowlisted(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    if (!isAllowedAuthRoute(request.method, request.url)) {
      return new Response(null, { status: 404 });
    }
    return handler(request);
  };
}

export const GET = allowlisted(betterAuth.GET);
export const POST = allowlisted(betterAuth.POST);

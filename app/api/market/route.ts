import { getMarket } from "@/lib/server/coinlore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const marketHeaders = { "cache-control": "no-store", "cross-origin-resource-policy": "same-origin" };

export function HEAD() {
  return new Response(null, { status: 405, headers: { ...marketHeaders, allow: "GET" } });
}

export async function GET(request: Request) {
  if (new URL(request.url).search) {
    return Response.json({ error: "unsupported-parameters" }, {
      status: 400,
      headers: marketHeaders,
    });
  }

  // Serve the calculator's same-origin fetch requests.
  if (request.headers.get("sec-fetch-site") !== "same-origin" || request.headers.get("sec-fetch-dest") !== "empty") {
    return Response.json({ error: "unsupported-request" }, {
      status: 403,
      headers: marketHeaders,
    });
  }

  const { snapshot, issue, nextAttempt } = await getMarket();
  const headers = new Headers(marketHeaders);
  if (issue === "rate-limited") {
    const remaining = Math.max(1, Math.ceil((nextAttempt - Date.now()) / 1_000));
    headers.set("retry-after", String(remaining));
  }

  return Response.json({ snapshot, issue }, {
    status: snapshot ? 200 : issue === "rate-limited" ? 429 : issue === "timeout" ? 504 : 503,
    headers,
  });
}

// Same-origin proxy to Koios Preprod.
//
// Koios answers CORS preflights with `Access-Control-Allow-Origin: *` but
// omits that header on the actual GET/POST responses, so every browser call
// to it is blocked (confirmed with curl). Node never enforces CORS, which is
// why the CLI scripts always worked while the web app read no vaults at all.
// Routing the browser through this handler keeps every request same-origin.

const KOIOS = "https://preprod.koios.rest/api/v1";

async function forward(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const target = `${KOIOS}/${path.map(encodeURIComponent).join("/")}${url.search}`;

  const headers: Record<string, string> = { accept: req.headers.get("accept") ?? "application/json" };
  const type = req.headers.get("content-type");
  if (type) headers["content-type"] = type;

  const upstream = await fetch(target, {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
    cache: "no-store",
  });

  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}

export const GET = forward;
export const POST = forward;

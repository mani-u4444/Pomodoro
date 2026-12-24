export const dynamic = "force-dynamic";

/**
 * Optional relay for the Google Apps Script endpoint. The browser talks to the
 * sheet directly first; if a network, extension or corporate proxy blocks that,
 * the same JSON is forwarded here. No environment variables are involved — the
 * URL and secret travel with the request from your own settings.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { url?: string; secret?: string } & Record<string, unknown>;
  const url = String(body.url || "").trim();
  if (!/^https:\/\/script\.google\.com\/(macros|u\/\d+\/macros)\/s\/[\w-]+\/(exec|dev)$/i.test(url)) {
    return Response.json({ ok: false, error: "That is not a valid Apps Script /exec URL." }, { status: 400 });
  }
  const { url: _u, ...payload } = body;
  void _u;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
    });
    const text = await res.text();
    try {
      return Response.json(JSON.parse(text));
    } catch {
          const needsAccess = /accounts\.google\.com|Sign in - Google Accounts/i.test(text);
          return Response.json(
            {
              ok: false,
              error: needsAccess
                ? "Google asked for a sign-in: re-deploy with “Who has access: Anyone”."
                : /not your fault|error|404|Whoops/i.test(text)
                  ? "Google could not run that deployment — the /exec URL is stale or the script failed to save. Deploy a new version and paste the URL again."
                  : "The script answered with a page instead of JSON — check the URL ends in /exec and that the deployment version is the newest one.",
            },
            { status: 502 },
          );
    }
  } catch (e) {
    return Response.json(
      { ok: false, error: e instanceof Error ? `Server could not reach Google: ${e.message}` : "Relay failed" },
      { status: 502 },
    );
  }
}

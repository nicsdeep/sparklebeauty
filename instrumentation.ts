// Next.js calls onRequestError for every error the server fails on while rendering a page,
// running a server action or answering a route. It is recorded, and emailed as lib/alerts.ts says.

export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routeType: string; routePath?: string },
) {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportError } = await import("@/lib/alerts");
  await reportError({
    source: `${context.routeType} ${request.method}`,
    path: context.routePath ?? request.path,
    message: error instanceof Error ? error.message : String(error),
  });
}

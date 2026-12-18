import type { Instrumentation } from "next";

/** Server errors (pages, route handlers, server actions) go to the error log. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { cleanReport } = await import("@/lib/monitoring");
  const { recordError } = await import("@/lib/monitoring-store");
  const err = error as Error & { digest?: string };
  const report = cleanReport({
    source: "server",
    message: err.message || String(error),
    stack: err.stack,
    digest: err.digest,
    path: request.path,
    where: `${context.routeType} ${context.routePath}`,
  });
  if (report) await recordError(report);
};

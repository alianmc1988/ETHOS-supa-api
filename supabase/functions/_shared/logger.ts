export function logError (context: string, err: unknown): void {
  const message = err instanceof Error ? err.message : String(err);
  console.error(JSON.stringify({ level: "error", context, message }));
}

export function logInfo (context: string, payload: Record<string, string>): void {
  console.log(JSON.stringify({ level: "info", context, ...payload }));
}

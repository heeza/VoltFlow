// shortcut: HttpTransport has no cancellation signal, add abort support if timed-out requests accumulate.
export async function withRequestDeadline<T>(request: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('request_deadline')), ms); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

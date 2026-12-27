// Parse incrementally so split UTF-8 characters and split SSE/NDJSON records survive.
export async function* linesFrom(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader(), decoder = new TextDecoder(); let pending = "";
  try {
    while (true) {
      const { value, done } = await reader.read(); pending += decoder.decode(value, { stream: !done });
      if (pending.length > 262144) throw new Error("The response record is too large.");
      let end: number;
      while ((end = pending.indexOf("\n")) >= 0) { yield pending.slice(0, end).replace(/\r$/, ""); pending = pending.slice(end + 1); }
      if (done) { if (pending) yield pending; break; }
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
}
export async function* providerEvents(stream: ReadableStream<Uint8Array>) {
  let data: string[] = [];
  for await (const line of linesFrom(stream)) {
    if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    if (!line && data.length) { const text = data.join("\n"); data = []; if (text === "[DONE]") return; yield JSON.parse(text) as Record<string, unknown>; }
  }
  if (data.length && data.join("\n") !== "[DONE]") yield JSON.parse(data.join("\n")) as Record<string, unknown>;
}

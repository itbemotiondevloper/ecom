import { ZodError, type ZodType } from "zod";

export async function validateJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    const maximumBytes = 65_536;
    if (declaredLength > maximumBytes) throw new Error("Request body too large");
    if (!request.body) throw new Error("Missing request body");
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximumBytes) { await reader.cancel(); throw new Error("Request body too large"); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ZodError([{ code: "custom", message: "Request body must be valid JSON and no larger than 64 KB", path: [] }]);
  }
  return schema.parse(body);
}

import { ZodError, type ZodType } from "zod";

export async function validateJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ZodError([{ code: "custom", message: "Request body must be valid JSON", path: [] }]);
  }
  return schema.parse(body);
}

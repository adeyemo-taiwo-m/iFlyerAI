import { createAppError, type AppError } from "@/lib/errors";
import { err, ok, type Result } from "@/types/result";

/**
 * Reads a request body as a stream while enforcing a strict maximum byte ceiling
 * even when Content-Length is missing or spoofed.
 */
export async function readBoundedRequestBytes(
  request: Request,
  maxBytes: number,
): Promise<Result<Buffer, AppError>> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return err(createAppError("UPLOAD_INVALID", "The payload is larger than the allowed size."));
  }

  if (!request.body) {
    const buffer = Buffer.from(await request.arrayBuffer());
    if (buffer.length > maxBytes) {
      return err(createAppError("UPLOAD_INVALID", "The payload is larger than the allowed size."));
    }
    return ok(buffer);
  }

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return err(createAppError("UPLOAD_INVALID", "The payload is larger than the allowed size."));
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return err(createAppError("VALIDATION_FAILED", "Could not read the request payload."));
  }

  return ok(Buffer.concat(chunks, totalBytes));
}

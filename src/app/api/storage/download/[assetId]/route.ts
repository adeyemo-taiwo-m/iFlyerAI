import { NextResponse, type NextRequest } from "next/server";

import { extensionFromMimeType, sanitizeDownloadFilename } from "@/lib/formats";
import { resolveSignedDownload } from "@/server/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await context.params;
  const expires = request.nextUrl.searchParams.get("expires");
  const sig = request.nextUrl.searchParams.get("sig");
  const isAttachment = request.nextUrl.searchParams.get("download") === "1";
  const requestedFilename = request.nextUrl.searchParams.get("filename");

  const resolved = resolveSignedDownload(assetId, expires, sig);
  if (!resolved.ok) {
    const status = resolved.error.code === "NOT_FOUND" ? 404 : 403;
    return NextResponse.json({ ok: false, error: resolved.error }, { status });
  }

  const { asset, bytes } = resolved.value;
  const ext = extensionFromMimeType(asset.mime_type);
  const rawBaseName = requestedFilename
    ? requestedFilename.replace(/\.[^.]+$/, "")
    : `sharpflyer-${asset.id.slice(0, 8)}`;
  const safeFilename = sanitizeDownloadFilename(rawBaseName, ext);
  const asciiFallback = safeFilename.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "'");
  const dispositionType = isAttachment ? "attachment" : "inline";

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": asset.mime_type,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, max-age=300",
      "Content-Disposition": `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`,
    },
  });
}

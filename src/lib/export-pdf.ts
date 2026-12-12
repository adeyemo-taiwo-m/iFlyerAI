/**
 * Wraps an exported flyer image URL into a standards-compliant single-page PDF 1.4 Blob
 * using baseline JPEG encoding (/DCTDecode) with exact flyer proportions.
 */

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function encodeAscii(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function buildSingleImagePdf(jpegBytes: Uint8Array, widthPx: number, heightPx: number): Blob {
  // Target 150 DPI page geometry (72 pt/in) so print proportions match the flyer canvas cleanly.
  const pageWidthPt = Number(((widthPx * 72) / 150).toFixed(2));
  const pageHeightPt = Number(((heightPx * 72) / 150).toFixed(2));

  const contentStream = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentStreamBytes = encodeAscii(contentStream);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let currentOffset = 0;

  const push = (bytes: Uint8Array) => {
    chunks.push(bytes);
    currentOffset += bytes.byteLength;
  };

  push(encodeAscii("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n"));

  // 1: Catalog
  offsets.push(currentOffset);
  push(encodeAscii("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"));

  // 2: Pages
  offsets.push(currentOffset);
  push(encodeAscii("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"));

  // 3: Page
  offsets.push(currentOffset);
  push(
    encodeAscii(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    ),
  );

  // 4: Image XObject
  offsets.push(currentOffset);
  push(
    encodeAscii(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`,
    ),
  );
  push(jpegBytes);
  push(encodeAscii("\nendstream\nendobj\n"));

  // 5: Page Content Stream
  offsets.push(currentOffset);
  push(
    encodeAscii(
      `5 0 obj\n<< /Length ${contentStreamBytes.byteLength} >>\nstream\n`,
    ),
  );
  push(contentStreamBytes);
  push(encodeAscii("endstream\nendobj\n"));

  // Cross-reference table
  const xrefOffset = currentOffset;
  const xrefLines = [`xref\n0 ${offsets.length}\n`, "0000000000 65535 f \n"];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  push(encodeAscii(xrefLines.join("")));

  // Trailer
  push(
    encodeAscii(
      `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
    ),
  );

  const bytes = concatUint8Arrays(chunks);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Blob([buffer], { type: "application/pdf" });
}

export async function createPdfBlobFromImageUrl(
  imageUrl: string,
  fallbackWidth: number,
  fallbackHeight: number,
): Promise<Blob> {
  const response = await fetch(imageUrl);
  if (!response.ok) {
    throw new Error("Could not load exported flyer image for PDF packaging.");
  }
  const sourceBlob = await response.blob();
  const objectUrl = URL.createObjectURL(sourceBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Could not decode exported flyer image."));
      element.src = objectUrl;
    });

    const width = img.naturalWidth || fallbackWidth;
    const height = img.naturalHeight || fallbackHeight;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas context is unavailable.");
    }
    ctx.fillStyle = "rgb(255, 255, 255)";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const jpegBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Could not encode flyer image for PDF."));
        },
        "image/jpeg",
        0.95,
      );
    });

    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    return buildSingleImagePdf(jpegBytes, width, height);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

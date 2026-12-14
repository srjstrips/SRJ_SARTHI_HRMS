export type UploadModule = "sop" | "kaizen" | "chat" | "profile";

export interface PresignPutInput {
  module: UploadModule;
  fileName: string;
  contentType: string;
  size: number;
}

export interface PresignPutResult {
  uploadUrl: string;
  key: string;
  expiresIn: number;
}

export interface UploadedFile {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
}

export async function uploadWithPresign(
  file: File | Blob,
  fileName: string,
  contentType: string,
  size: number,
  module: UploadModule,
  authFetch: (path: string, init: RequestInit) => Promise<Response>,
): Promise<UploadedFile> {
  const presignRes = await authFetch("/storage/presign-put", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module, fileName, contentType, size }),
  });
  if (!presignRes.ok) {
    const err = await presignRes.json().catch(() => ({ message: "Presign failed" }));
    throw new Error(err.message ?? "Presign failed");
  }
  const { uploadUrl, key }: PresignPutResult = await presignRes.json();

  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!putRes.ok) throw new Error(`Upload failed: ${putRes.status}`);

  return { key, fileName, contentType, size };
}

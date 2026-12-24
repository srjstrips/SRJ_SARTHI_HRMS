import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { api, apiBaseUrl, apiFile } from "./client";
import { storage } from "../auth/storage";

export type Picked = DocumentPicker.DocumentPickerAsset;

/** Let the user choose one file. Returns null when they cancel. */
export async function pickFile(types: string[]): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true, multiple: false });
  return r.canceled ? null : r.assets[0] ?? null;
}

/** Multipart form with the picked file under `field` (works on phones and the web build). */
export function fileForm(f: Picked, field = "file"): FormData {
  const fd = new FormData();
  const type = f.mimeType ?? "application/octet-stream";
  if (Platform.OS === "web" && f.file) fd.append(field, f.file, f.name);
  else fd.append(field, { uri: f.uri, name: f.name, type } as any);
  return fd;
}

/** Same flow as @sarthi/shared uploadWithPresign: ask the API for an upload URL, then PUT the bytes. */
export async function uploadPresigned(f: Picked, module: "sop" | "kaizen" | "chat" | "profile") {
  const contentType = f.mimeType ?? "application/octet-stream";
  const blob = Platform.OS === "web" && f.file ? f.file : await (await fetch(f.uri)).blob();
  const size = f.size ?? blob.size;
  const { uploadUrl, key } = await api<{ uploadUrl: string; key: string }>("/storage/presign-put", {
    method: "POST",
    body: JSON.stringify({ module, fileName: f.name, contentType, size }),
  });
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: blob });
  if (!put.ok) throw new Error(`Upload failed: ${put.status}`);
  return { key, fileName: f.name, contentType, size };
}

/** Download a PDF the API serves behind login, then open it (browser tab on web, share/open sheet on phones). */
export async function openAuthedPdf(path: string, fileName: string) {
  if (Platform.OS === "web") {
    const res = await apiFile(path);
    if (!res.ok) throw new Error("Download failed");
    window.open(URL.createObjectURL(await res.blob()), "_blank");
    return;
  }
  const dest = `${FileSystem.cacheDirectory}${fileName.replace(/[^\w.-]+/g, "_")}`;
  const get = async () =>
    FileSystem.downloadAsync(`${apiBaseUrl()}/api${path}`, dest, {
      headers: { Authorization: `Bearer ${(await storage.get("accessToken")) ?? ""}` },
    });
  let r = await get();
  if (r.status === 401) {
    await api("/users/me"); // refreshes the access token if it expired
    r = await get();
  }
  if (r.status !== 200) throw new Error("Download failed");
  if (!(await Sharing.isAvailableAsync())) throw new Error("Opening files is not supported on this phone");
  await Sharing.shareAsync(r.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: fileName });
}

/** Pick several files at once (any type). */
export async function pickFiles(): Promise<Picked[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: true });
  return r.canceled ? [] : r.assets ?? [];
}

/** Download any file the API serves behind login and open it (new tab on web, open/share sheet on phones). */
export async function openAuthedFile(path: string, fileName: string, mime?: string) {
  if (Platform.OS === "web") {
    const res = await apiFile(path);
    if (!res.ok) throw new Error("Download failed");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const dest = `${FileSystem.cacheDirectory}${Date.now()}-${fileName.replace(/[^\w.-]+/g, "_")}`;
  const get = async () =>
    FileSystem.downloadAsync(`${apiBaseUrl()}/api${path}`, dest, {
      headers: { Authorization: `Bearer ${(await storage.get("accessToken")) ?? ""}` },
    });
  let r = await get();
  if (r.status === 401) {
    await api("/users/me"); // refreshes the access token if it expired
    r = await get();
  }
  if (r.status !== 200) throw new Error("Download failed");
  if (!(await Sharing.isAvailableAsync())) throw new Error("Opening files is not supported on this phone");
  await Sharing.shareAsync(r.uri, { mimeType: mime || "application/octet-stream", dialogTitle: fileName });
}

/** Android arka plan denetimine verilen herkese açık Firebase istemci bilgileri (sır değildir). */
export function pushCfg(): { apiKey: string; projectId: string } | null {
  const apiKey = (import.meta.env["VITE_FIREBASE_API_KEY"] as string | undefined)?.trim();
  const projectId = (import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined)?.trim();
  return apiKey && projectId ? { apiKey, projectId } : null;
}

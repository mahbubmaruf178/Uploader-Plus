import { signal } from "./signal";
import ws from "./ws";
import type { TelemetrySnapshot } from "@/types/app";

export const telemetrySignal = signal<TelemetrySnapshot>({
  downloadSpeed: 0,
  uploadSpeed: 0,
  diskFreeBytes: 0,
  diskTotalBytes: 0,
  diskUsedPercent: 0,
  cpuPercent: 0,
  ramUsedBytes: 0,
  ramTotalBytes: 0,
  ramFreeBytes: 0,
  ramUsedPercent: 0,
  downloadDir: "",
  timestamp: 0,
});

let isInitialized = false;

export function initTelemetry(): () => void {
  if (isInitialized) return () => {};
  isInitialized = true;

  const handleTelemetry = (data: any) => {
    if (!data) return;
    const prev = telemetrySignal.value;
    telemetrySignal.value = {
      ...prev,
      ...(data.download_speed !== undefined ? { downloadSpeed: Number(data.download_speed) || 0 } : {}),
      ...(data.upload_speed !== undefined ? { uploadSpeed: Number(data.upload_speed) || 0 } : {}),
      ...(data.disk_free_bytes !== undefined ? { diskFreeBytes: Number(data.disk_free_bytes) || 0 } : {}),
      ...(data.disk_total_bytes !== undefined ? { diskTotalBytes: Number(data.disk_total_bytes) || 0 } : {}),
      ...(data.disk_used_percent !== undefined ? { diskUsedPercent: Number(data.disk_used_percent) || 0 } : {}),
      ...(data.cpu_percent !== undefined ? { cpuPercent: Number(data.cpu_percent) || 0 } : {}),
      ...(data.ram_used_bytes !== undefined ? { ramUsedBytes: Number(data.ram_used_bytes) || 0 } : {}),
      ...(data.ram_total_bytes !== undefined ? { ramTotalBytes: Number(data.ram_total_bytes) || 0 } : {}),
      ...(data.ram_free_bytes !== undefined ? { ramFreeBytes: Number(data.ram_free_bytes) || 0 } : {}),
      ...(data.ram_used_percent !== undefined ? { ramUsedPercent: Number(data.ram_used_percent) || 0 } : {}),
      ...(data.download_dir !== undefined ? { downloadDir: data.download_dir || "" } : {}),
      timestamp: Number(data.timestamp) || Math.floor(Date.now() / 1000),
    };
  };

  ws.on("system/telemetry", handleTelemetry);

  const requestSnapshot = () => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      ws.send("system/telemetry", {});
    }
  };

  requestSnapshot();
  ws.on("ws/open", requestSnapshot);

  return () => {
    ws.off("system/telemetry", handleTelemetry);
    ws.off("ws/open", requestSnapshot);
    isInitialized = false;
  };
}

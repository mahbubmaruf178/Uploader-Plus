import type { JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { formatBytes, formatSpeedBps } from "../helpers";
import type { ConfiguredProvider, DashboardStats } from "../types";
import { KpiCardShell } from "./KpiCardShell";
import { HostManagerKpiCard } from "./HostManagerKpiCard";

interface KpiCardsGridProps {
  stats: DashboardStats;
  configuredProviders: ConfiguredProvider[];
}

export function KpiCardsGrid(props: KpiCardsGridProps): JSX.Element {
  const navigate = useNavigate();

  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <KpiCardShell
        title="All Downloads"
        hoverBorderClass="hover:border-indigo-500/40"
        iconBoxClass="bg-indigo-500/10 border-indigo-500/20 text-lg"
        icon={<>⬇️</>}
        onClick={() => navigate("/download")}
        footer={
          <>
            <span>
              HTTP: <strong class="text-slate-200">{props.stats.downloads.http_count || 0}</strong> ·
              Torrent: <strong class="text-slate-200">{props.stats.downloads.torrent_count || 0}</strong>
            </span>
            <span class="font-mono text-slate-300">
              {formatBytes(props.stats.downloads.total_downloaded_bytes || 0)}
            </span>
          </>
        }
      >
        <div class="flex items-baseline justify-between">
          <span class="text-3xl font-extrabold text-white font-mono">
            {props.stats.downloads.total || 0}
          </span>
          <span class="text-xs font-mono font-bold text-indigo-400">
            ↓ {formatSpeedBps(props.stats.downloads.download_speed || 0)}
          </span>
        </div>
      </KpiCardShell>

      <KpiCardShell
        title="All Uploads"
        hoverBorderClass="hover:border-sky-500/40"
        iconBoxClass="bg-sky-500/10 border-sky-500/20 text-sky-400"
        icon={Icons.cloudUpload("w-5 h-5")}
        onClick={() => navigate("/uploder")}
        footer={
          <>
            <span>
              Auto: <strong class="text-slate-200">{props.stats.uploads.auto_total || 0}</strong> ·
              Manual: <strong class="text-slate-200">{props.stats.uploads.manual_total || 0}</strong>
            </span>
            <span class="font-mono text-slate-300">
              {formatBytes(props.stats.uploads.total_uploaded_bytes || 0)}
            </span>
          </>
        }
      >
        <div class="flex items-baseline justify-between">
          <span class="text-3xl font-extrabold text-white font-mono">
            {props.stats.uploads.total || 0}
          </span>
          <span class="text-xs font-mono font-bold text-sky-400">
            ↑ {formatSpeedBps(props.stats.uploads.upload_speed || 0)}
          </span>
        </div>
      </KpiCardShell>

      <KpiCardShell
        title="AutoMotion Config"
        hoverBorderClass="hover:border-emerald-500/40"
        iconBoxClass="bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
        icon={Icons.bot("w-5 h-5")}
        onClick={() => navigate("/automotion")}
        footer={
          <>
            <span>
              Enabled: <strong class="text-emerald-400">{props.stats.automotion.active_count || 0}</strong> ·
              Disabled: <strong class="text-amber-400">{props.stats.automotion.disabled_count || 0}</strong>
            </span>
            <span>
              Queue: <strong class="text-indigo-400">{props.stats.automotion.active_uploads || 0}</strong>
            </span>
          </>
        }
      >
        <div class="flex items-baseline justify-between">
          <div>
            <span class="text-3xl font-extrabold text-white font-mono">
              {props.stats.automotion.config_count || 0}
            </span>
            <span class="text-xs text-slate-400 ml-1.5">rules</span>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 flex items-center gap-1">
            {Icons.zap("w-3 h-3")} <span>{props.stats.automotion.active_count || 0} Active</span>
          </span>
        </div>
      </KpiCardShell>

      <HostManagerKpiCard
        hosts={props.stats.hosts}
        configuredProviders={props.configuredProviders}
        onNavigate={() => navigate("/host")}
      />
    </div>
  );
}

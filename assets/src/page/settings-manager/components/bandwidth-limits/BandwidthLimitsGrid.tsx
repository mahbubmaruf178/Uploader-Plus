import type { JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { ConcurrencyLimitCard } from "./ConcurrencyLimitCard";
import { SpeedLimitCard } from "./SpeedLimitCard";
import { UploadChunkSizeCard } from "./UploadChunkSizeCard";

function ConcurrencyCards(props: { draft: AppSettings }): JSX.Element {
  return (
    <>
      <ConcurrencyLimitCard
        field="MaxActiveDownloads"
        title="Max Active Downloads"
        subtitle="Simultaneous running download tasks"
        description="Maximum concurrent active download tasks. Additional tasks wait in QUEUED state and start automatically as active downloads finish."
        max={50}
        note="Queued state above ceiling"
        value={props.draft.MaxActiveDownloads}
      />
      <ConcurrencyLimitCard
        field="MaxActiveUploads"
        title="Max Active Uploads"
        subtitle="Simultaneous running host uploads"
        description="Maximum concurrent host uploads in AutoMotion and manual upload queues. Additional tasks wait in QUEUED state."
        max={30}
        note="AutoMotion & manual queue"
        value={props.draft.MaxActiveUploads}
      />
    </>
  );
}

function SpeedLimitCards(props: { draft: AppSettings }): JSX.Element {
  return (
    <>
      <SpeedLimitCard
        field="GlobalDownloadLimit"
        title="Global Download Speed Limit"
        subtitle="Total bandwidth shared across all downloads"
        note="e.g. 10485760 (10 MB/s)"
        currentSpeed={props.draft.GlobalDownloadLimit || 0}
      />
      <SpeedLimitCard
        field="GlobalUploadLimit"
        title="Global Upload Speed Limit"
        subtitle="Total bandwidth shared across uploads & seeding"
        note="e.g. 5242880 (5 MB/s)"
        currentSpeed={props.draft.GlobalUploadLimit || 0}
      />
    </>
  );
}

export function BandwidthLimitsGrid(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
      <ConcurrencyCards draft={props.draft} />
      <SpeedLimitCards draft={props.draft} />
      <UploadChunkSizeCard chunkSize={props.draft.ChunkSize} />
    </div>
  );
}

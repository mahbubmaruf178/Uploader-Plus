import type { JSX } from "solid-js";
import Breadcrumbs from "./Breadcrumbs";
import { CategoryFilterTabs } from "./file-header/CategoryFilterTabs";
import { HeaderNavActions } from "./file-header/HeaderNavActions";
import { SearchInputBar } from "./file-header/SearchInputBar";
import { ViewSortControls } from "./file-header/ViewSortControls";
import { uploadFileToCurrentPath } from "./file-header/uploadLocalFile";

export default function FileHeader(): JSX.Element {
  let fileInputRef: HTMLInputElement | undefined;
  const onFileChange = async (e: Event & { currentTarget: HTMLInputElement }) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    await uploadFileToCurrentPath(file);
    e.currentTarget.value = "";
  };

  return (
    <div class="flex-none bg-slate-900/80 backdrop-blur-md border-b border-slate-700/50 shadow-sm z-30">
      <input type="file" ref={fileInputRef} onChange={(e) => void onFileChange(e)} class="hidden" />
      <div class="p-4 space-y-3.5">
        <div class="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
          <div class="w-full md:flex-1 overflow-x-auto thin-scroll">
            <Breadcrumbs />
          </div>
          <SearchInputBar />
        </div>
        <CategoryFilterTabs />
        <div class="flex flex-wrap items-center justify-between gap-3">
          <HeaderNavActions onUploadClick={() => fileInputRef?.click()} />
          <ViewSortControls />
        </div>
      </div>
    </div>
  );
}

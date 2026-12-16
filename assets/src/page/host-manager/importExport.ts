/**
 * Host configuration import and export modal actions and JSON parsing.
 */

import { providersSignal } from "@/lib/providers";
import type { HostAccount } from "@/types/app";
import { fetchHosts } from "./quotaActions";
import {
  exportModalOpenSignal,
  exportingLoadingSignal,
  hostGroup,
  hostsSignal,
  importModeSignal,
  importModalOpenSignal,
  importParsedConfigSignal,
  importRawJSONSignal,
  importSelectedAccountsSignal,
  importSelectedHostsSignal,
  importingLoadingSignal,
  selectedExportHostsSignal,
  showToast,
  type ParsedImportHostEntry,
} from "./state";

const getConfiguredHostKeys = (): string[] => {
  const hosts = hostsSignal.value;
  if (!hosts) return [];
  return Object.keys(hosts).filter((k) => (hosts[k]?.upload?.length ?? 0) > 0);
};

export const openExportModal = (): void => {
  selectedExportHostsSignal.value = getConfiguredHostKeys();
  exportModalOpenSignal.value = true;
};

export const closeExportModal = (): void => {
  exportModalOpenSignal.value = false;
};

export const toggleExportHost = (hostKey: string): void => {
  const current = [...selectedExportHostsSignal.value];
  const idx = current.indexOf(hostKey);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else {
    current.push(hostKey);
  }
  selectedExportHostsSignal.value = current;
};

export const selectAllExportHosts = (selectAll = true): void => {
  selectedExportHostsSignal.value = selectAll ? getConfiguredHostKeys() : [];
};

export const downloadExportConfig = async (): Promise<void> => {
  exportingLoadingSignal.value = true;
  try {
    const res = await hostGroup.get("export-config", {
      hosts: selectedExportHostsSignal.value,
    });
    if (res && res.status === "ok") {
      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(res.config, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", res.filename || "uploaderplus-hosts.json");
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      showToast(`Exported host configuration to ${res.filename}`, "success");
      exportModalOpenSignal.value = false;
    } else {
      showToast(res?.message || "Failed to export config", "error");
    }
  } catch (err: any) {
    showToast(`Export error: ${err.message}`, "error");
  } finally {
    exportingLoadingSignal.value = false;
  }
};

export const copyExportConfig = async (): Promise<void> => {
  exportingLoadingSignal.value = true;
  try {
    const res = await hostGroup.get("export-config", {
      hosts: selectedExportHostsSignal.value,
    });
    if (res && res.status === "ok") {
      await navigator.clipboard.writeText(JSON.stringify(res.config, null, 2));
      showToast("Copied host configuration JSON to clipboard!", "success");
    } else {
      showToast(res?.message || "Failed to export config", "error");
    }
  } catch (err: any) {
    showToast(`Copy error: ${err.message}`, "error");
  } finally {
    exportingLoadingSignal.value = false;
  }
};

export const openImportModal = (): void => {
  importRawJSONSignal.value = "";
  importParsedConfigSignal.value = null;
  importSelectedHostsSignal.value = {};
  importSelectedAccountsSignal.value = {};
  importModeSignal.value = "merge";
  importModalOpenSignal.value = true;
};

export const closeImportModal = (): void => {
  importModalOpenSignal.value = false;
  importParsedConfigSignal.value = null;
};

const extractParsedHostEntries = (parsed: Record<string, any>) => {
  const hostEntries: Record<string, ParsedImportHostEntry> = {};
  const selectedHosts: Record<string, boolean> = {};
  const selectedAccounts: Record<string, Record<string, boolean>> = {};
  const unknownHosts: string[] = [];
  let totalAccounts = 0;

  const knownProviderIds = new Set<string>([
    ...providersSignal.value.map((p) => p.id.toLowerCase()),
    ...Object.keys(hostsSignal.value || {}).map((k) => k.toLowerCase()),
  ]);

  Object.keys(parsed).forEach((k) => {
    const hLower = k.toLowerCase().trim();
    const val = parsed[k];
    const uploads: HostAccount[] = Array.isArray(val)
      ? val
      : val && Array.isArray(val.upload)
        ? val.upload
        : [];
    if (uploads.length === 0) return;
    if (knownProviderIds.size > 0 && !knownProviderIds.has(hLower)) {
      unknownHosts.push(hLower);
      return;
    }
    hostEntries[hLower] = {
      key: hLower,
      upload_url: val?.upload_url || "",
      accounts: uploads,
    };
    selectedHosts[hLower] = true;
    selectedAccounts[hLower] = {};
    uploads.forEach((acc) => {
      if (acc.title) {
        selectedAccounts[hLower][acc.title] = true;
        totalAccounts++;
      }
    });
  });

  return { hostEntries, selectedHosts, selectedAccounts, unknownHosts, totalAccounts };
};

export const parseImportJSON = (rawText: string): void => {
  importRawJSONSignal.value = rawText;
  if (!rawText || !rawText.trim()) {
    importParsedConfigSignal.value = null;
    importSelectedHostsSignal.value = {};
    importSelectedAccountsSignal.value = {};
    return;
  }
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("JSON must be a valid host configuration object");
    }
    const { hostEntries, selectedHosts, selectedAccounts, unknownHosts, totalAccounts } =
      extractParsedHostEntries(parsed);

    if (Object.keys(hostEntries).length === 0) {
      importParsedConfigSignal.value = {
        error:
          unknownHosts.length > 0
            ? `No recognized host providers found. Unrecognized provider key(s): ${unknownHosts.join(", ")}`
            : "No host accounts found in this JSON structure",
        hosts: {},
        totalAccounts: 0,
        unknownHosts,
      };
      return;
    }

    importSelectedHostsSignal.value = selectedHosts;
    importSelectedAccountsSignal.value = selectedAccounts;
    importParsedConfigSignal.value = {
      error: null,
      hosts: hostEntries,
      totalAccounts,
      unknownHosts,
      raw: parsed,
    };
  } catch (err: any) {
    importParsedConfigSignal.value = {
      error: `Invalid JSON: ${err.message}`,
      hosts: {},
      totalAccounts: 0,
    };
  }
};

export const handleImportFile = (file: File | null | undefined): void => {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    parseImportJSON(String(e.target?.result ?? ""));
  };
  reader.readAsText(file);
};

export const toggleImportHost = (hostKey: string, isChecked: boolean): void => {
  importSelectedHostsSignal.value = {
    ...importSelectedHostsSignal.value,
    [hostKey]: isChecked,
  };

  const parsed = importParsedConfigSignal.value?.hosts?.[hostKey];
  if (parsed?.accounts) {
    const nextAccMap: Record<string, boolean> = {
      ...(importSelectedAccountsSignal.value[hostKey] || {}),
    };
    parsed.accounts.forEach((acc) => {
      if (acc.title) {
        nextAccMap[acc.title] = isChecked;
      }
    });
    importSelectedAccountsSignal.value = {
      ...importSelectedAccountsSignal.value,
      [hostKey]: nextAccMap,
    };
  }
};

export const toggleImportAccount = (
  hostKey: string,
  accountTitle: string,
  isChecked: boolean
): void => {
  const nextAccMap: Record<string, boolean> = {
    ...(importSelectedAccountsSignal.value[hostKey] || {}),
    [accountTitle]: isChecked,
  };
  importSelectedAccountsSignal.value = {
    ...importSelectedAccountsSignal.value,
    [hostKey]: nextAccMap,
  };

  importSelectedHostsSignal.value = {
    ...importSelectedHostsSignal.value,
    [hostKey]: Object.values(nextAccMap).some(Boolean),
  };
};

export const selectAllImport = (selectAll = true): void => {
  const parsed = importParsedConfigSignal.value;
  if (!parsed || !parsed.hosts) return;
  const hosts: Record<string, boolean> = {};
  const accounts: Record<string, Record<string, boolean>> = {};
  Object.keys(parsed.hosts).forEach((hKey) => {
    hosts[hKey] = selectAll;
    accounts[hKey] = {};
    parsed.hosts[hKey].accounts.forEach((acc) => {
      if (acc.title) {
        accounts[hKey][acc.title] = selectAll;
      }
    });
  });
  importSelectedHostsSignal.value = hosts;
  importSelectedAccountsSignal.value = accounts;
};

export const applyImportConfig = async (): Promise<void> => {
  const parsed = importParsedConfigSignal.value;
  if (!parsed || parsed.error || !parsed.raw) {
    showToast("Please provide a valid host configuration JSON file", "error");
    return;
  }

  const selectedHostsMap = importSelectedHostsSignal.value;
  const selectedHostsList = Object.keys(selectedHostsMap).filter((k) => selectedHostsMap[k]);
  if (selectedHostsList.length === 0) {
    showToast("Please select at least one host provider to import", "error");
    return;
  }

  const selectedAccountsMap = importSelectedAccountsSignal.value;
  const filteredAccountsMap: Record<string, string[]> = {};
  let totalCount = 0;

  selectedHostsList.forEach((hKey) => {
    const accMap = selectedAccountsMap[hKey] || {};
    const titles = Object.keys(accMap).filter((t) => accMap[t]);
    filteredAccountsMap[hKey] = titles;
    totalCount += titles.length;
  });

  if (totalCount === 0) {
    showToast("Please select at least one account to import", "error");
    return;
  }

  importingLoadingSignal.value = true;
  try {
    const res = await hostGroup.get("import-config", {
      config: parsed.raw,
      selected_hosts: selectedHostsList,
      selected_accounts: filteredAccountsMap,
      mode: importModeSignal.value || "merge",
    });
    if (res && res.status === "ok") {
      if (Number(res.total_imported) === 0) {
        showToast(
          res.message ||
            "No accounts were imported. Check that provider keys and account titles are valid.",
          "error"
        );
      } else {
        showToast(res.message || `Successfully imported ${totalCount} account(s)!`, "success");
        importModalOpenSignal.value = false;
        void fetchHosts();
      }
    } else {
      showToast(res?.message || "Failed to import host configuration", "error");
    }
  } catch (err: any) {
    showToast(`Import error: ${err.message}`, "error");
  } finally {
    importingLoadingSignal.value = false;
  }
};

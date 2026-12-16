import { createEffect, createMemo, createSignal } from "solid-js";
import {
  s3ProvidersSignal,
  providersLoadedSignal,
  fetchProviders,
  getProvider,
  getS3ProviderSpec,
  type ProviderFieldSpec,
} from "@/lib/providers";
import {
  modalOpenSignal,
  editingItemSignal,
  formDataSignal,
  oauthFlowSignal,
  updateFormData,
  resetOAuthFlow,
  resetTelegramAuthFlow,
} from "../../signals";
import { EMPTY_FORM } from "../../helpers";

export function useAccountForm() {
  const [s3Search, setS3Search] = createSignal("");

  createEffect(() => {
    if (modalOpenSignal.value && !providersLoadedSignal.value) {
      void fetchProviders();
    }
    if (!modalOpenSignal.value) {
      setS3Search("");
    }
  });

  const formData = () => formDataSignal.value;
  const editingItem = () => editingItemSignal.value;
  const oauthFlow = () => oauthFlowSignal.value;
  const currentProvider = () => getProvider(formData().hostname);
  const fields = () => currentProvider()?.fields || [];
  const isS3 = () => formData().hostname === "s3";
  const selectedS3 = createMemo(() => getS3ProviderSpec(formData().device_id || "aws"));

  const filteredS3Providers = createMemo(() => {
    const q = s3Search().trim().toLowerCase();
    const list = s3ProvidersSignal.value;
    if (!q) return list;
    const matched = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
    const active = selectedS3();
    if (!matched.some((p) => p.id === active.id)) {
      return [active, ...matched];
    }
    return matched;
  });

  const handleHostChange = (nextHost: string) => {
    resetTelegramAuthFlow();
    resetOAuthFlow(nextHost);
    if (!editingItem()) {
      formDataSignal.value = {
        ...EMPTY_FORM,
        hostname: nextHost,
        device_id: nextHost === "s3" ? "aws" : "",
        title: formData().title || "",
      };
    } else {
      updateFormData({ hostname: nextHost });
    }
  };

  const handleSelectS3Provider = (nextProviderId: string) => {
    const prevSpec = selectedS3();
    const nextSpec = getS3ProviderSpec(nextProviderId);
    const currentHost = String(formData().host || "").trim();
    const shouldAutofillHost =
      !currentHost ||
      (prevSpec.default_endpoint && currentHost === prevSpec.default_endpoint);
    updateFormData({
      device_id: nextSpec.id,
      ...(shouldAutofillHost
        ? { host: nextSpec.id === "aws" ? "" : nextSpec.default_endpoint || "" }
        : {}),
    });
  };

  const resolveFieldLabel = (f: ProviderFieldSpec): string => {
    if (!isS3()) return f.label;
    const spec = selectedS3();
    if (f.key === "host") {
      return spec.endpoint_required
        ? "Endpoint URL *"
        : "Endpoint URL (Optional for Amazon S3)";
    }
    if (f.key === "two_fa") {
      return spec.location_constraint_required
        ? "Location Constraint *"
        : "Location Constraint / Region (Optional)";
    }
    if (f.key === "api_key" || f.key === "pass") {
      return `${f.label} *`;
    }
    return f.label;
  };

  const resolveFieldPlaceholder = (f: ProviderFieldSpec): string => {
    if (!isS3()) return f.placeholder || "";
    const spec = selectedS3();
    if (f.key === "host") return spec.endpoint_placeholder || f.placeholder || "";
    if (f.key === "two_fa") return spec.location_placeholder || f.placeholder || "";
    return f.placeholder || "";
  };

  const resolveFieldRequired = (f: ProviderFieldSpec): boolean => {
    if (!isS3()) return !!f.required;
    const spec = selectedS3();
    if (f.key === "host") return spec.endpoint_required;
    if (f.key === "two_fa") return spec.location_constraint_required;
    return !!f.required;
  };

  return {
    s3Search,
    setS3Search,
    formData,
    editingItem,
    oauthFlow,
    currentProvider,
    fields,
    isS3,
    selectedS3,
    filteredS3Providers,
    handleHostChange,
    handleSelectS3Provider,
    resolveFieldLabel,
    resolveFieldPlaceholder,
    resolveFieldRequired,
  };
}

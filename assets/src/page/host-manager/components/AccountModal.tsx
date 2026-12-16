import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  modalOpenSignal,
  isSavingSignal,
  closeModal,
  handleSaveHost,
} from "../signals";
import { useAccountForm } from "./account-modal/useAccountForm";
import { OAuthSection } from "./account-modal/OAuthSection";
import { TelegramAuthSection } from "./account-modal/TelegramAuthSection";
import { S3Fields } from "./account-modal/S3Fields";
import { ProviderHeaderFields, ProviderFields } from "./account-modal/ProviderFields";
import { ModalFooter } from "./account-modal/ModalFooter";

export function AccountModal(): JSX.Element {
  const form = useAccountForm();

  return (
    <Show when={modalOpenSignal.value}>
      <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-lg w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto scrollbar-thin">
          <div class="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 class="text-lg font-bold text-white">
              {form.editingItem() ? "Edit Host Account" : "Add Host Account"}
            </h3>
            <button
              onClick={() => closeModal()}
              class="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              {Icons.close("w-4 h-4")}
            </button>
          </div>

          <form onSubmit={handleSaveHost} class="space-y-4">
            <ProviderHeaderFields
              hostname={form.formData().hostname}
              isEditing={!!form.editingItem()}
              title={form.formData().title || ""}
              onHostChange={form.handleHostChange}
            />

            <Show when={form.isS3()}>
              <S3Fields
                search={form.s3Search()}
                onSearchChange={form.setS3Search}
                selectedS3={form.selectedS3()}
                filteredProviders={form.filteredS3Providers()}
                onSelectProvider={form.handleSelectS3Provider}
              />
            </Show>

            <Show when={form.currentProvider()?.has_oauth}>
              <OAuthSection
                hostname={form.formData().hostname}
                providerTitle={form.currentProvider()?.oauth_title}
                oauthFlow={form.oauthFlow()}
                formData={form.formData()}
              />
            </Show>

            <ProviderFields
              fields={form.fields()}
              formData={form.formData()}
              resolveLabel={form.resolveFieldLabel}
              resolvePlaceholder={form.resolveFieldPlaceholder}
              resolveRequired={form.resolveFieldRequired}
            />

            <Show when={form.formData().hostname === "telegram"}>
              <TelegramAuthSection />
            </Show>

            <ModalFooter
              isSaving={isSavingSignal.value}
              isEditing={!!form.editingItem()}
              onClose={closeModal}
            />
          </form>
        </div>
      </div>
    </Show>
  );
}

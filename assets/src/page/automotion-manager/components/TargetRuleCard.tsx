import { Show, type JSX } from "solid-js";
import type { AutoMotionTarget } from "@/types/app";
import { TargetRuleEditor } from "./target-rule/TargetRuleEditor";
import { TargetRuleSummary } from "./target-rule/TargetRuleSummary";
import { useTargetRule } from "./target-rule/useTargetRule";

export interface TargetRuleCardProps {
  target: AutoMotionTarget;
  idx: number;
}

export default function TargetRuleCard(props: TargetRuleCardProps): JSX.Element {
  const rule = useTargetRule(() => props.idx, () => props.target);
  const cardCls = () =>
    rule.isEditing()
      ? "bg-indigo-950/20 border-indigo-500/50"
      : props.target.enabled !== false
        ? "bg-slate-900/70 border-slate-800/90"
        : "bg-slate-950/50 border-slate-800/40 opacity-60";

  return (
    <div class={`p-3.5 rounded-xl border transition-all ${cardCls()}`}>
      <Show
        when={rule.isEditing() && rule.editingDraft()}
        fallback={<TargetRuleSummary target={props.target} idx={props.idx} isHostConfigured={rule.isHostConfigured()} />}
      >
        {(draft) => (
          <TargetRuleEditor
            idx={props.idx}
            draft={draft()}
            activeHost={rule.activeHost()}
            hostAccounts={rule.hostAccounts()}
            fallbackAccounts={rule.fallbackHostAccounts()}
          />
        )}
      </Show>
    </div>
  );
}

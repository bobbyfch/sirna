import { Fragment } from "react";
import { Check, ChevronRight, Download, Eye, UploadCloud } from "lucide-react";
import { useI18n } from "../i18n";

type WorkflowStepId = "choose" | "review";

const STEPS = [
  { id: "choose", label: ["Pilih", "Choose"], icon: UploadCloud },
  { id: "review", label: ["Tinjau", "Review"], icon: Eye },
  { id: "download", label: ["Unduh", "Download"], icon: Download },
] as const;

export function WorkflowSteps({ current }: { current: WorkflowStepId }) {
  const { isEn, t } = useI18n();
  const currentIndex = STEPS.findIndex(step => step.id === current);

  return (
    <div
      className="sirna-workflow"
      role="list"
      aria-label={t("Alur Sirna", "Sirna workflow")}
    >
      {STEPS.map((step, index) => {
        const Icon = index < currentIndex ? Check : step.icon;
        const active = index === currentIndex;
        const done = index < currentIndex;

        return (
          <Fragment key={step.id}>
            <div
              role="listitem"
              aria-current={active ? "step" : undefined}
              data-done={done ? "true" : undefined}
              className="sirna-workflow-step"
            >
              <span className="sirna-workflow-icon">
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="sirna-workflow-label">{isEn ? step.label[1] : step.label[0]}</span>
            </div>
            {index < STEPS.length - 1 && (
              <ChevronRight
                key={`next-${step.id}`}
                className="sirna-workflow-arrow h-3.5 w-3.5"
                aria-hidden="true"
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

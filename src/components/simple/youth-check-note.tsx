import { ShieldCheck } from "lucide-react";
import { OPERATOR } from "@/lib/operator";
import { useI18n } from "@/lib/i18n";

/** Jugendliche kann nur buchen, wer sich einmal persönlich ausgewiesen hat. Das steht hier, bevor jemand etwas ausfüllt. */
export function YouthCheckNote({ helperName }: { helperName: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-4 rounded-2xl border border-warning-line bg-warning-soft p-5 text-xl">
      <ShieldCheck aria-hidden className="size-8 shrink-0 text-warning" />
      <div className="min-w-0 flex-1 basis-60 space-y-3">
        <p>{t("app.simpleView.youthCheck", { helperName })}</p>
        <p>
          {t("app.simpleView.youthCheckContact")}{" "}
          <a
            href={`mailto:${OPERATOR.email}`}
            className="inline-block py-2 font-semibold underline underline-offset-4 [overflow-wrap:anywhere]"
          >
            {OPERATOR.email}
          </a>
        </p>
      </div>
    </div>
  );
}

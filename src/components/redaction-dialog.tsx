import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { idWatermarkText, rectFromPoints, type RedactionRect } from "@/lib/id-check";
import { ImageValidationError, prepareImageForUpload } from "@/lib/image-upload";
import { useI18n } from "@/lib/i18n";

type Point = { x: number; y: number };

/**
 * Ausweisfoto im Browser schwärzen und als Kopie kennzeichnen. Erst das fertige Bild wird weitergegeben,
 * das Original wird nie hochgeladen.
 */
export function RedactionDialog({
  file,
  maxBytes,
  keepPortrait = false,
  onDone,
  onCancel,
}: {
  file: File | null;
  maxBytes: number;
  /** Das Lichtbild bleibt sichtbar, weil ein Gesichtsbild zum Vergleich mitkommt */
  keepPortrait?: boolean;
  onDone: (result: File) => void;
  onCancel: () => void;
}) {
  const { t, tm } = useI18n();
  const [url, setUrl] = useState<string | null>(null);
  const [rects, setRects] = useState<RedactionRect[]>([]);
  const [draft, setDraft] = useState<RedactionRect | null>(null);
  const [busy, setBusy] = useState(false);
  const start = useRef<Point | null>(null);

  useEffect(() => {
    setRects([]);
    setDraft(null);
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  function point(e: PointerEvent<HTMLDivElement>): Point {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  }

  function finishRect(e: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const rect = rectFromPoints(start.current, point(e));
    start.current = null;
    setDraft(null);
    if (rect) setRects((prev) => [...prev, rect]);
  }

  async function apply() {
    if (!file) return;
    setBusy(true);
    try {
      onDone(await prepareImageForUpload(file, { maxBytes, redactions: rects, watermark: idWatermarkText() }));
    } catch (e) {
      toast.error(e instanceof ImageValidationError ? tm(e.message) : t("app.common.theImageCouldntBeProcessed"));
    } finally {
      setBusy(false);
    }
  }

  const style = (r: RedactionRect) => ({
    left: `${r.x * 100}%`,
    top: `${r.y * 100}%`,
    width: `${r.w * 100}%`,
    height: `${r.h * 100}%`,
  });

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("app.redactionDialog.blackOutDetailsThatArent")}</DialogTitle>
          <DialogDescription>
            {t(keepPortrait ? "app.faceCheck.redactKeepPortrait" : "app.redactionDialog.useYourFingerOrMouse")}
          </DialogDescription>
        </DialogHeader>
        {/* shrink-0: Passt das Fenster nicht auf den Bildschirm, würde sonst das Bild zu einer Linie gequetscht. Höchstens halb so
            hoch wie der Bildschirm: Auf dem Bild zeichnet der Finger, daneben muss Platz zum Scrollen bleiben. */}
        {url && (
          <div
            className="relative w-fit max-w-full shrink-0 self-center cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-border"
            data-testid="redaction-area"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              start.current = point(e);
            }}
            onPointerMove={(e) => start.current && setDraft(rectFromPoints(start.current, point(e)))}
            onPointerUp={finishRect}
            onPointerCancel={() => {
              start.current = null;
              setDraft(null);
            }}
          >
            <img src={url} alt={t("app.redactionDialog.yourIdPhoto")} draggable={false} className="block h-auto max-h-[50dvh] w-auto max-w-full" />
            {rects.map((r, i) => (
              <div key={i} className="absolute bg-black" style={style(r)} />
            ))}
            {draft && <div className="absolute border border-white bg-black/70" style={style(draft)} />}
          </div>
        )}
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {t("app.redactionDialog.whenYouApplyItThe", { x: rects.length === 0
            ? t("app.redactionDialog.nothingBlackedOutYetIf")
            : t("app.redactionDialog.blackedOut", { count: rects.length, x: rects.length === 1 ? t("app.redactionDialog.box") : t("app.redactionDialog.boxes") }) })}
        </p>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={rects.length === 0 || busy}
            onClick={() => setRects((prev) => prev.slice(0, -1))}
          >
            <Undo2 className="mr-1.5 size-4" />
            {t("app.redactionDialog.removeLastBox")}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void apply()}>
            {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
            {t("app.redactionDialog.applyImage")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { idWatermarkText, rectFromPoints, type RedactionRect } from "@/lib/id-check";
import { ImageValidationError, prepareImageForUpload } from "@/lib/image-upload";

type Point = { x: number; y: number };

/**
 * Ausweisfoto im Browser schwärzen und als Kopie kennzeichnen. Erst das fertige Bild wird weitergegeben,
 * das Original wird nie hochgeladen.
 */
export function RedactionDialog({
  file,
  maxBytes,
  onDone,
  onCancel,
}: {
  file: File | null;
  maxBytes: number;
  onDone: (result: File) => void;
  onCancel: () => void;
}) {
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
      toast.error(e instanceof ImageValidationError ? e.message : "Das Bild konnte nicht verarbeitet werden.");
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
          <DialogTitle>Nicht benötigte Angaben schwärzen</DialogTitle>
          <DialogDescription>
            Ziehe mit Finger oder Maus schwarze Felder über alles außer Name, Geburtsdatum, Gültigkeit und deinem
            Prüfcode. Das passiert nur in deinem Browser.
          </DialogDescription>
        </DialogHeader>
        {url && (
          <div
            className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-glass-border"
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
            <img src={url} alt="Dein Ausweisfoto" draggable={false} className="block w-full" />
            {rects.map((r, i) => (
              <div key={i} className="absolute bg-black" style={style(r)} />
            ))}
            {draft && <div className="absolute border border-white bg-black/70" style={style(draft)} />}
          </div>
        )}
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {rects.length === 0
            ? "Noch nichts geschwärzt. Ist auf deinem Foto schon alles abgedeckt, kannst du es direkt übernehmen."
            : `${rects.length} ${rects.length === 1 ? "Feld" : "Felder"} geschwärzt.`}{" "}
          Beim Übernehmen wird das Bild als Kopie gekennzeichnet.
        </p>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={rects.length === 0 || busy}
            onClick={() => setRects((prev) => prev.slice(0, -1))}
          >
            <Undo2 className="mr-1.5 size-4" />
            Letztes Feld entfernen
          </Button>
          <Button type="button" disabled={busy} onClick={() => void apply()}>
            {busy && <Loader2 className="mr-2 size-4 animate-spin" />}
            Bild übernehmen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

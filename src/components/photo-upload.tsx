import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  IMAGE_ACCEPT,
  ImageValidationError,
  UPLOAD_EXT,
  UPLOAD_MIME,
  prepareImageForUpload,
} from "@/lib/image-upload";
import { useI18n } from "@/lib/i18n";

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB, muss zum Bucket-Limit in der Migration passen

/** Extrahiert den Storage-Pfad aus einer öffentlichen Supabase-Storage-URL. */
function pathFromPublicUrl(url: string): string | null {
  const marker = "/listing-photos/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

export function PhotoUpload({
  helperId,
  listingId,
  photos,
  onChange,
  disabled,
}: {
  helperId: string;
  listingId: string;
  photos: string[];
  onChange: (photos: string[]) => void;
  disabled?: boolean;
}) {
  const { t, tm } = useI18n();
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Während des Hochladens kann ein Foto entfernt werden: Am Ende zählt der Stand von dann.
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      toast.error(t("app.photoUpload.atMostPhotosPerListing", { MAXPHOTOS: MAX_PHOTOS }));
      return;
    }

    const toUpload = Array.from(files).slice(0, remaining);
    setIsUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const original of toUpload) {
        // Nur echte Bilder: Typ + Magic Bytes prüfen, Bild neu erzeugen (entfernt versteckte Daten/EXIF).
        let file: File;
        try {
          file = await prepareImageForUpload(original, {
            maxBytes: MAX_FILE_SIZE,
            maxDimension: 2000,
            minDimension: 100,
          });
        } catch (e) {
          toast.error(
            `${original.name}: ${
              e instanceof ImageValidationError ? tm(e.message) : t("app.common.theImageCouldntBeProcessed")
            }`,
          );
          continue;
        }

        const path = `${helperId}/${listingId}/${crypto.randomUUID()}.${UPLOAD_EXT}`;

        const { error } = await supabase.storage
          .from("listing-photos")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: UPLOAD_MIME,
          });
        if (error) {
          toast.error(
            t("app.photoUpload.uploadFailed", { name: original.name, message: tm(error.message) }),
          );
          continue;
        }

        const { data } = supabase.storage
          .from("listing-photos")
          .getPublicUrl(path);
        uploadedUrls.push(data.publicUrl);
      }

      if (uploadedUrls.length > 0) {
        onChange([...latest.current, ...uploadedUrls].slice(0, MAX_PHOTOS));
      }
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleRemove(url: string) {
    const path = pathFromPublicUrl(url);
    onChange(photos.filter((p) => p !== url));
    if (path) {
      const { error } = await supabase.storage
        .from("listing-photos")
        .remove([path]);
      if (error) {
        // Nicht kritisch: das Bild ist aus dem Angebot entfernt, auch wenn
        // die Datei im Storage übrig bleibt (verwaist, aber nicht sichtbar).
        console.error(
          "Foto konnte nicht aus dem Storage gelöscht werden:",
          error.message,
        );
      }
    }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((url) => (
          <div
            key={url}
            className="group relative aspect-square overflow-hidden rounded-xl border border-border"
          >
            <img
              src={url}
              alt={t("app.photoUpload.listingPhoto")}
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={() => handleRemove(url)}
              disabled={disabled}
              className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-background text-foreground transition focus-visible:opacity-100 disabled:hidden pointer-coarse:size-9 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100"
              aria-label={t("app.photoUpload.removePhoto")}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}

        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={disabled || isUploading}
            className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/50 text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50"
          >
            {isUploading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <ImagePlus className="size-5" />
            )}
            <span className="text-xs">{t("app.photoUpload.addPhoto")}</span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />

      <p className="text-xs text-muted-foreground">
        {t("app.photoUpload.upToPhotosMax5", { MAXPHOTOS: MAX_PHOTOS })}
      </p>
    </div>
  );
}

/**
 * Anpassbares Dashboard
 *
 * Zeigt eine Liste von Bereichen (Widgets) in einem zweispaltigen Raster und
 * lässt jede Person selbst bestimmen, was sie sieht:
 *  - Bereiche ein- und ausblenden
 *  - Reihenfolge per Ziehen oder mit den Pfeil-Tasten ändern
 *  - halbe oder ganze Breite wählen
 *  - Dichte "Bequem" oder "Kompakt"
 *  - Schnellauswahl: "Alles zeigen", "Nur das Wichtigste", "Zurücksetzen"
 *
 * Die Auswahl wird pro Dashboard-Art und Nutzer im Browser gespeichert
 * (siehe src/lib/dashboard-layout.ts).
 */

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Reorder, useDragControls } from "framer-motion";
import { ArrowDown, ArrowUp, GripVertical, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  defaultLayout,
  isDefaultLayout,
  layoutStorageKey,
  loadLayout,
  moveWidget,
  reconcileLayout,
  reorderWidgets,
  saveLayout,
  setDensity,
  setWidgetVisible,
  setWidgetWidth,
  showAllWidgets,
  showEssentialWidgets,
  type DashboardDensity,
  type DashboardLayout,
  type WidgetMeta,
  type WidgetPref,
  type WidgetWidth,
} from "@/lib/dashboard-layout";
import { useI18n } from "@/lib/i18n";

export interface DashboardWidget {
  /** Stabile ID - wird gespeichert, daher nach der Veröffentlichung nicht mehr ändern. */
  id: string;
  /** Name im Anpassen-Panel. */
  title: string;
  /** Eine kurze Erklärung im Anpassen-Panel: Was sehe ich hier? */
  description: string;
  defaultWidth?: WidgetWidth;
  defaultVisible?: boolean;
  /** Gehört zur Ansicht "Nur das Wichtigste". */
  essential?: boolean;
  /** Gibt der Bereich null zurück, wird er (samt Lücke) nicht angezeigt. */
  render: () => ReactNode;
}

const DensityContext = createContext<DashboardDensity>("comfortable");

/** Bereiche können damit z. B. weniger Zeilen anzeigen, wenn "Kompakt" gewählt ist. */
export function useDashboardDensity(): DashboardDensity {
  return useContext(DensityContext);
}

const toMeta = (w: DashboardWidget): WidgetMeta => ({
  id: w.id,
  defaultWidth: w.defaultWidth ?? "half",
  defaultVisible: w.defaultVisible ?? true,
  essential: w.essential ?? false,
});

/** Aufeinanderfolgende Bereiche mit halber Breite bilden eine Gruppe, ganze Breite steht allein. */
function groupRows(prefs: WidgetPref[]): WidgetPref[][] {
  const rows: WidgetPref[][] = [];
  for (const pref of prefs) {
    const last = rows.at(-1);
    if (pref.width === "half" && last?.[0].width === "half") last.push(pref);
    else rows.push([pref]);
  }
  return rows;
}

/** Rechts steht der lange Bereich (z. B. "Meine Aufträge" mit Fortschritt), links die kurzen: So enden beide Spalten etwa gleich. */
const isRightColumn = (index: number) => index % 4 === 1;

export function CustomizableDashboard({
  scope,
  widgets,
}: {
  /** Name dieses Dashboards, z. B. "customer" - trennt die gespeicherten Einstellungen. */
  scope: string;
  widgets: DashboardWidget[];
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const storageKey = layoutStorageKey(scope, user?.id);
  const metas = useMemo(() => widgets.map(toMeta), [widgets]);
  const metasRef = useRef(metas);
  metasRef.current = metas;

  const [layout, setLayout] = useState<DashboardLayout>(() => loadLayout(storageKey, metas));
  const [panelOpen, setPanelOpen] = useState(false);

  // Meldet sich jemand später an oder wechselt das Konto, die passenden Einstellungen laden.
  const loadedKey = useRef(storageKey);
  useEffect(() => {
    if (loadedKey.current === storageKey) return;
    loadedKey.current = storageKey;
    setLayout(loadLayout(storageKey, metasRef.current));
  }, [storageKey]);

  // Abgleich bei jedem Rendern: neue Bereiche tauchen auf, entfernte verschwinden.
  const effective = useMemo(() => reconcileLayout(layout, metas), [layout, metas]);
  const byId = useMemo(() => new Map(widgets.map((w) => [w.id, w])), [widgets]);
  const customized = !isDefaultLayout(effective, metas);

  const commit = (change: (l: DashboardLayout) => DashboardLayout) => {
    const next = change(effective);
    setLayout(next);
    saveLayout(storageKey, next, metas);
  };

  const visible = effective.widgets.filter((p) => p.visible && byId.has(p.id));
  const compact = effective.density === "compact";
  const gap = compact ? "gap-3" : "gap-5";
  const rows = groupRows(visible);

  return (
    <DensityContext.Provider value={effective.density}>
      {visible.length === 0 ? (
        <Card className="mt-6 border-border bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <p className="text-sm text-muted-foreground">
              {t("app.customizableDashboard.allSectionsAreHiddenThats")}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" onClick={() => commit(showAllWidgets)}>
                {t("app.customizableDashboard.showEverything")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPanelOpen(true)}>
                {t("app.customizableDashboard.customize")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className={cn("mt-6 flex flex-col", gap)}>
          {rows.map((row) => {
            const cell = (pref: WidgetPref, order?: number) => (
              <div key={pref.id} data-widget={pref.id} style={{ order }} className="min-w-0 empty:hidden">
                {byId.get(pref.id)!.render()}
              </div>
            );
            if (row[0].width === "full") return cell(row[0]);
            // Halbe Breite: zwei unabhängige Spalten, damit neben kurzen Bereichen keine leeren Flächen entstehen.
            // Am Handy lösen sich die Spalten auf und "order" stellt die gewählte Reihenfolge wieder her.
            const column = (right: boolean) => (
              <div className={cn("contents min-w-0 lg:flex lg:flex-col", gap)}>
                {row.map((pref, i) => (isRightColumn(i) === right ? cell(pref, i) : null))}
              </div>
            );
            return (
              <div key={row[0].id} className={cn("flex flex-col lg:grid lg:grid-cols-2 lg:items-start", gap)}>
                {column(false)}
                {column(true)}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="ghost" size="sm" className="-ml-3 text-muted-foreground" onClick={() => setPanelOpen(true)}>
          <SlidersHorizontal className="size-4" />
          {t("app.customizableDashboard.customizeOverview")}
        </Button>
        {customized && (
          <button
            type="button"
            className="min-h-9 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
            onClick={() => commit(() => defaultLayout(metas))}
          >
            {t("app.customizableDashboard.restoreDefault")}
          </button>
        )}
      </div>

      <CustomizePanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        layout={effective}
        widgets={byId}
        metas={metas}
        customized={customized}
        onChange={commit}
      />
    </DensityContext.Provider>
  );
}

/* ------------------------------------------------------------------ *
 * Anpassen-Panel
 * ------------------------------------------------------------------ */

function CustomizePanel({
  open,
  onOpenChange,
  layout,
  widgets,
  metas,
  customized,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: DashboardLayout;
  widgets: Map<string, DashboardWidget>;
  metas: WidgetMeta[];
  customized: boolean;
  onChange: (change: (l: DashboardLayout) => DashboardLayout) => void;
}) {
  const { t } = useI18n();
  const rows = layout.widgets.filter((p) => widgets.has(p.id));
  const visibleCount = rows.filter((p) => p.visible).length;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent flush className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md">
        <SheetHeader className="space-y-1 border-b border-border p-6 pr-12 text-left">
          <SheetTitle className="font-brand text-xl">{t("app.customizableDashboard.customizeOverview")}</SheetTitle>
          <SheetDescription>
            {t("app.customizableDashboard.chooseWhatYouWantTo")}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 p-6">
          <section aria-labelledby="dash-quick" className="space-y-2">
            <h3 id="dash-quick" className="text-sm font-medium">
              {t("app.customizableDashboard.quickSelection")}
            </h3>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => onChange(showAllWidgets)}>
                {t("app.customizableDashboard.showEverything2")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onChange((l) => showEssentialWidgets(l, metas))}
              >
                {t("app.customizableDashboard.onlyTheEssentials")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5"
                disabled={!customized}
                onClick={() => onChange(() => defaultLayout(metas))}
              >
                <RotateCcw className="size-3.5" />
                {t("app.customizableDashboard.reset")}
              </Button>
            </div>
          </section>

          <section aria-labelledby="dash-density" className="space-y-2">
            <h3 id="dash-density" className="text-sm font-medium">
              {t("app.customizableDashboard.display")}
            </h3>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={layout.density}
              onValueChange={(v) => v && onChange((l) => setDensity(l, v as DashboardDensity))}
              className="justify-start"
              aria-label={t("app.customizableDashboard.displayDensity")}
            >
              <ToggleGroupItem value="comfortable" className="px-3">
                {t("app.customizableDashboard.comfortable")}
              </ToggleGroupItem>
              <ToggleGroupItem value="compact" className="px-3">
                {t("app.customizableDashboard.compact")}
              </ToggleGroupItem>
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              {t("app.customizableDashboard.compactShowsFewerRowsPer")}
            </p>
          </section>

          <section aria-labelledby="dash-widgets" className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h3 id="dash-widgets" className="text-sm font-medium">
                {t("app.common.sections")}
              </h3>
              <span className="text-xs text-muted-foreground">
                {t("app.customizableDashboard.ofVisible", { visibleCount, count: rows.length })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("app.customizableDashboard.dragTheHandleOrUse")}
            </p>
            <Reorder.Group
              axis="y"
              as="ul"
              values={rows.map((p) => p.id)}
              onReorder={(ids: string[]) => onChange((l) => reorderWidgets(l, ids))}
              className="space-y-2"
            >
              {rows.map((pref, index) => (
                <WidgetRow
                  key={pref.id}
                  pref={pref}
                  widget={widgets.get(pref.id)!}
                  isFirst={index === 0}
                  isLast={index === rows.length - 1}
                  onMove={(delta) => onChange((l) => moveWidget(l, pref.id, delta))}
                  onVisible={(v) => onChange((l) => setWidgetVisible(l, pref.id, v))}
                  onWidth={(w) => onChange((l) => setWidgetWidth(l, pref.id, w))}
                />
              ))}
            </Reorder.Group>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function WidgetRow({
  pref,
  widget,
  isFirst,
  isLast,
  onMove,
  onVisible,
  onWidth,
}: {
  pref: WidgetPref;
  widget: DashboardWidget;
  isFirst: boolean;
  isLast: boolean;
  onMove: (delta: -1 | 1) => void;
  onVisible: (visible: boolean) => void;
  onWidth: (width: WidgetWidth) => void;
}) {
  const { t } = useI18n();
  const controls = useDragControls();

  return (
    <Reorder.Item
      value={pref.id}
      as="li"
      dragListener={false}
      dragControls={controls}
      className={cn(
        "rounded-xl border border-border bg-card p-3",
        !pref.visible && "opacity-60",
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={t("app.customizableDashboard.move", { title: widget.title })}
          onPointerDown={(e) => controls.start(e)}
          className="-ml-1 cursor-grab touch-none rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{widget.title}</p>
          <p className="text-xs text-muted-foreground">{widget.description}</p>
        </div>
        <Switch
          checked={pref.visible}
          onCheckedChange={onVisible}
          aria-label={t("app.customizableDashboard.show", { title: widget.title })}
        />
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pl-7">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={pref.width}
          onValueChange={(v) => v && onWidth(v as WidgetWidth)}
          aria-label={t("app.customizableDashboard.widthOf", { title: widget.title })}
          disabled={!pref.visible}
        >
          <ToggleGroupItem value="half" className="whitespace-nowrap px-2 text-xs">
            {t("app.customizableDashboard.halfWidth")}
          </ToggleGroupItem>
          <ToggleGroupItem value="full" className="whitespace-nowrap px-2 text-xs">
            {t("app.customizableDashboard.fullWidth")}
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={isFirst}
            aria-label={t("app.customizableDashboard.moveUp", { title: widget.title })}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8"
            disabled={isLast}
            aria-label={t("app.customizableDashboard.moveDown", { title: widget.title })}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="size-4" />
          </Button>
        </div>
      </div>
    </Reorder.Item>
  );
}

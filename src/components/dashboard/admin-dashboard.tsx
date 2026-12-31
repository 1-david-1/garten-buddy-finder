import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BarChart3,
  Info,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Wrench,
} from "lucide-react";
import { parseEuroToCents } from "@/lib/money";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Bar,
  BarChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { YouthVerificationAdmin } from "@/components/dashboard/youth-verification-admin";
import { SecondStepCard } from "@/components/auth/second-step";
import { ReportsAdmin } from "@/components/dashboard/reports-admin";
import { SystemStatusAdmin } from "@/components/dashboard/system-status-admin";
import { IdentityVerificationAdmin } from "@/components/dashboard/identity-verification-admin";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DashboardShell, type DashboardNavItem } from "@/components/dashboard/dashboard-shell";
import {
  CustomizableDashboard,
  type DashboardWidget,
} from "@/components/dashboard/customizable-dashboard";
import { useI18n } from "@/lib/i18n";
import { ROLE_LABELS } from "@/lib/role-labels";
import {
  adjustTrustScore,
  deleteAdminUser,
  getAdminAuditLog,
  getAdminGigs,
  getAdminOverview,
  getAdminSettings,
  getAdminUsers,
  setUserVerified,
  updateAdminSetting,
} from "@/lib/admin.functions";

type GigStatusFilter =
  | "all"
  | "draft"
  | "open"
  | "negotiating"
  | "pending_helper"
  | "assigned"
  | "in_progress"
  | "completed"
  | "cancelled";

/** So viele Nutzer stehen höchstens gleichzeitig auf der Seite. Gesucht wird in allen. */
const USER_ROWS = 200;

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  completed: "default",
  in_progress: "secondary",
  assigned: "secondary",
  negotiating: "outline",
  pending_helper: "outline",
  open: "outline",
  cancelled: "destructive",
  draft: "outline",
};

const settingHints: Record<string, string> = {
  maintenance_mode: "Nur Admins kommen noch in die App. Alle anderen sehen einen Wartungshinweis.",
  registration_enabled: "Aus: Niemand kann ein neues Konto anlegen, außer eingeladene Eltern.",
  max_gig_budget_cents: "Höhere Aufträge lehnt die Plattform ab.",
};

const settingLabels: Record<string, string> = {
  maintenance_mode: "Wartungsmodus",
  registration_enabled: "Registrierung erlaubt",
  max_gig_budget_cents: "Höchster Betrag pro Auftrag (Euro)",
};

function formatEuros(cents: number, locale: string) {
  return (cents / 100).toLocaleString(locale, { style: "currency", currency: "EUR" });
}

function formatDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function formatDateTime(iso: string, locale: string) {
  return new Date(iso).toLocaleString(locale);
}

// Rohen JSON-Settingwert in einen bearbeitbaren String umwandeln
function valueToInputString(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "boolean") return String(value);
  // Die einzige Zahl ist der Höchstbetrag: gespeichert in Cent, bearbeitet in Euro
  if (typeof value === "number") return (value / 100).toString().replace(".", ",");
  return String(value ?? "");
}

// Bearbeiteten String anhand des ursprünglichen Werttyps zurück in JSON umwandeln
function inputStringToValue(raw: string, original: unknown): string | number | boolean | string[] {
  if (typeof original === "boolean") return raw === "true";
  if (typeof original === "number") {
    // Ungültiges geht unverändert an den Server, der es mit einer klaren Meldung ablehnt (vorher wurde daraus still 0).
    return parseEuroToCents(raw) ?? raw;
  }
  if (Array.isArray(original)) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return raw;
}

export function AdminDashboard() {
  const { t, locale } = useI18n();
  const intlLocale = locale === "de" ? "de-DE" : "en-GB";
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("overview");
  // Am Handy ist die Reiter-Leiste breiter als der Bildschirm: den gewählten Reiter ins Bild holen.
  useEffect(() => {
    document.querySelector('[role="tab"][data-state="active"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);
  const [userSearch, setUserSearch] = useState("");
  const [gigStatusFilter, setGigStatusFilter] = useState<GigStatusFilter>("all");
  const [settingDrafts, setSettingDrafts] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    displayName: string;
  } | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

  const navItems: DashboardNavItem[] = [
    {
      key: "admin",
      label: t("admin.title"),
      href: "/admin",
      icon: <ShieldCheck className="size-4" />,
    },
    {
      key: "dashboard",
      label: t("admin.nav.backToDashboard"),
      href: "/dashboard",
      icon: <BarChart3 className="size-4" />,
    },
  ];

  // ---- Übersicht -----------------------------------------------------
  const getOverviewFn = useServerFn(getAdminOverview);
  const overviewQ = useQuery({ queryKey: ["admin-overview"], queryFn: () => getOverviewFn() });

  const updateSettingFn = useServerFn(updateAdminSetting);
  const quickSettingMutation = useMutation({
    mutationFn: (input: { key: string; value: boolean }) => updateSettingFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  // ---- Nutzer ----------------------------------------------------------
  const getUsersFn = useServerFn(getAdminUsers);
  const usersQ = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => getUsersFn(),
    enabled: tab === "users",
  });

  const setVerifiedFn = useServerFn(setUserVerified);
  const verifyMutation = useMutation({
    mutationFn: (input: { userId: string; verified: boolean }) => setVerifiedFn({ data: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
    onError: (e) => toast.error((e as Error).message),
  });

  const adjustTrustFn = useServerFn(adjustTrustScore);
  const trustMutation = useMutation({
    mutationFn: (input: { userId: string; delta: number }) => adjustTrustFn({ data: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
    onError: (e) => toast.error((e as Error).message),
  });

  const deleteUserFn = useServerFn(deleteAdminUser);
  const deleteMutation = useMutation({
    mutationFn: (input: { userId: string; reason: string }) => deleteUserFn({ data: input }),
    onSuccess: () => {
      toast.success("Profil gelöscht");
      setDeleteTarget(null);
      setDeleteReason("");
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["admin-audit"] });
    },
    onError: (err) => toast.error((err as Error).message),
  });

  const filteredUsers = useMemo(() => {
    const rows = usersQ.data?.users ?? [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((u) =>
      [
        u.displayName,
        u.city,
        u.youthDetails?.childEmail,
        u.youthDetails?.guardianName,
        u.youthDetails?.guardianEmail,
        u.youthDetails?.guardianAccountName,
        u.youthDetails?.guardianAccountEmail,
      ].some((value) => value?.toLowerCase().includes(q)),
    );
  }, [usersQ.data, userSearch]);

  // ---- Aufträge ----------------------------------------------------------
  const getGigsFn = useServerFn(getAdminGigs);
  const gigsQ = useQuery({
    queryKey: ["admin-gigs", gigStatusFilter],
    queryFn: () => getGigsFn({ data: { status: gigStatusFilter } }),
    enabled: tab === "gigs",
  });

  // ---- Einstellungen -------------------------------------------------
  const getSettingsFn = useServerFn(getAdminSettings);
  const settingsQ = useQuery({
    queryKey: ["admin-settings"],
    queryFn: () => getSettingsFn(),
    enabled: tab === "settings",
  });

  const saveSettingMutation = useMutation({
    mutationFn: (input: { key: string; value: string | number | boolean | string[] }) =>
      updateSettingFn({ data: input }),
    onSuccess: (_res, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-settings"] });
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      setSettingDrafts((prev) => {
        const next = { ...prev };
        delete next[variables.key];
        return next;
      });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  // ---- Audit-Log -------------------------------------------------------
  const getAuditFn = useServerFn(getAdminAuditLog);
  const auditQ = useQuery({
    queryKey: ["admin-audit"],
    queryFn: () => getAuditFn(),
    enabled: tab === "audit",
  });

  const isForbidden =
    overviewQ.isLoadingError && (overviewQ.error as Error)?.message?.includes("Forbidden");

  if (isForbidden) {
    return (
      <DashboardShell title={t("admin.title")} navItems={navItems} activeKey="admin">
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>{t("admin.forbidden.title")}</AlertTitle>
          <AlertDescription>{t("admin.forbidden.body")}</AlertDescription>
        </Alert>
      </DashboardShell>
    );
  }

  // Übersicht: jede Karte ist ein Bereich, den man ein-/ausblenden und umsortieren kann.
  const overview = overviewQ.data;
  const overviewWidgets: DashboardWidget[] = overview
    ? [
        {
          id: "kpis",
          title: "Kennzahlen",
          description: "Nutzer, aktive Aufträge, Umsatzvolumen und offene Streitfälle.",
          defaultWidth: "full",
          essential: true,
          render: () => (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
              {[
                {
                  label: t("admin.overview.kpi.totalUsers"),
                  value: overview.kpis.totalUsers,
                  sub: `${overview.kpis.totalHelpers} ${t("admin.overview.kpi.helpers")}, ${overview.kpis.totalCustomers} ${t("admin.overview.kpi.customers")}`,
                },
                {
                  label: t("admin.overview.kpi.activeGigs"),
                  value: overview.kpis.activeGigs,
                  sub: `${overview.kpis.completedGigs} ${t("admin.overview.kpi.completedGigs")}`,
                },
                {
                  label: t("admin.overview.kpi.grossVolume"),
                  value: formatEuros(overview.kpis.grossVolumeCents, intlLocale),
                  sub: `${t("admin.overview.kpi.platformFees")}: ${formatEuros(overview.kpis.platformFeesCents, intlLocale)}`,
                },
                {
                  label: t("admin.overview.kpi.openDisputes"),
                  value: overview.kpis.openDisputes,
                  alert: overview.kpis.openDisputes > 0,
                },
              ].map((k) => (
                <div key={k.label} className="bg-card p-4 sm:p-5">
                  <dt className="text-sm text-muted-foreground">{k.label}</dt>
                  <dd className={`mt-1 font-brand text-2xl tabular-nums ${k.alert ? "text-destructive" : ""}`}>{k.value}</dd>
                  {k.sub && <dd className="mt-0.5 text-xs text-muted-foreground">{k.sub}</dd>}
                </div>
              ))}
            </dl>
          ),
        },
        {
          id: "growth-chart",
          title: "Wachstum",
          description: "Neue Registrierungen und Aufträge im Zeitverlauf.",
          render: () => (
        <Card className="h-full border-border bg-card">
          <CardHeader>
            <CardTitle className="font-brand text-xl">
              {t("admin.overview.chart.title")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {t("admin.overview.chart.sub")}
            </p>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.growthChart}>
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--color-muted-foreground)", fontSize: 11 }}
                />
                <YAxis hide />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  contentStyle={{
                    background: "var(--color-background)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="signups"
                  name={t("admin.overview.chart.signups")}
                  fill="var(--color-primary)"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="gigs"
                  name={t("admin.overview.chart.gigs")}
                  fill="var(--color-chart-2)"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
          ),
        },
        {
          id: "status-breakdown",
          title: "Aufträge nach Status",
          description: "Verteilung aller Aufträge auf ihre Status.",
          render: () => (
        <Card className="h-full border-border bg-card">
          <CardHeader>
            <CardTitle className="font-brand text-xl">
              {t("admin.overview.statusBreakdown.title")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {t("admin.overview.statusBreakdown.sub")}
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {(() => {
              const total = overview.gigStatusBreakdown.reduce(
                (s, b) => s + b.count,
                0,
              );
              return overview.gigStatusBreakdown.map((b) => (
                <div key={b.status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      {t(`status.${b.status}`)}
                    </span>
                    <span className="font-medium">{b.count}</span>
                  </div>
                  <Progress
                    value={total > 0 ? (b.count / total) * 100 : 0}
                    className="h-1.5"
                  />
                </div>
              ));
            })()}
          </CardContent>
        </Card>
          ),
        },
        {
          id: "quick-settings",
          title: "Schnelleinstellungen",
          description: "Wartungsmodus und Registrierung mit einem Schalter ändern.",
          essential: true,
          render: () => (
        <Card className="h-full border-border bg-card">
          <CardHeader>
            <CardTitle className="font-brand text-xl">
              {t("admin.overview.quickSettings.title")}
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {t("admin.overview.quickSettings.sub")}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <Wrench className="size-4 text-muted-foreground" />
                <span className="text-sm">{t("admin.overview.quickSettings.maintenance")}</span>
              </div>
              <Switch
                checked={overview.quickSettings.maintenanceMode}
                disabled={quickSettingMutation.isPending}
                onCheckedChange={(checked) =>
                  quickSettingMutation.mutate({ key: "maintenance_mode", value: checked })
                }
              />
            </div>
            <div className="flex items-center justify-between py-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-muted-foreground" />
                <span className="text-sm">
                  {t("admin.overview.quickSettings.registration")}
                </span>
              </div>
              <Switch
                checked={overview.quickSettings.registrationEnabled}
                disabled={quickSettingMutation.isPending}
                onCheckedChange={(checked) =>
                  quickSettingMutation.mutate({
                    key: "registration_enabled",
                    value: checked,
                  })
                }
              />
            </div>
          </CardContent>
        </Card>
          ),
        },
        {
          id: "audit-preview",
          title: "Letzte Admin-Aktionen",
          description: "Die jüngsten Einträge aus dem Audit-Log.",
          render: () => (
        <Card className="h-full border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="font-brand text-xl">
                {t("admin.overview.auditPreview.title")}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {t("admin.overview.auditPreview.sub")}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setTab("audit")}>
              {t("admin.overview.auditPreview.viewAll")}
            </Button>
          </CardHeader>
          <CardContent>
            {overview.recentAuditLog.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("admin.overview.auditPreview.empty")}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {overview.recentAuditLog.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between border-b border-border pb-2 last:border-0 last:pb-0"
                  >
                    <span>
                      <span className="font-medium">{entry.adminName}</span>{" "}
                      <span className="text-muted-foreground">{entry.action}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(entry.createdAt, intlLocale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
          ),
        },
      ]
    : [];

  return (
    <DashboardShell title={t("admin.title")} navItems={navItems} activeKey="admin">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-brand text-3xl">{t("admin.title")}</h1>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList className="no-scrollbar h-12 w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">
            {t("admin.nav.overview")}
          </TabsTrigger>
          <TabsTrigger value="users">
            {t("admin.nav.users")}
          </TabsTrigger>
          <TabsTrigger value="gigs">
            {t("admin.nav.gigs")}
          </TabsTrigger>
          <TabsTrigger value="settings">
            {t("admin.nav.settings")}
          </TabsTrigger>
          <TabsTrigger value="youth">
            Verifizierung
          </TabsTrigger>
          <TabsTrigger value="reports">
            Meldungen
          </TabsTrigger>
          <TabsTrigger value="system">
            Systemstatus
          </TabsTrigger>
          <TabsTrigger value="audit">
            {t("admin.nav.audit")}
          </TabsTrigger>
        </TabsList>

        {/* ------------------------------------------------------------ */}
        {/* Übersicht                                                     */}
        {/* ------------------------------------------------------------ */}
        <TabsContent value="overview" className="mt-6 space-y-6">
          {overviewQ.isLoadingError && !isForbidden ? (
            <Alert variant="destructive">
              <AlertTitle>{t("admin.error.title")}</AlertTitle>
              <AlertDescription>
                {(overviewQ.error as Error)?.message ?? t("admin.error.generic")}
              </AlertDescription>
            </Alert>
          ) : overviewQ.isLoading || !overviewQ.data ? (
            <p className="text-muted-foreground">{t("common.loading")}</p>
          ) : (
              <CustomizableDashboard scope="admin" widgets={overviewWidgets} />
          )}
        </TabsContent>

        {/* ------------------------------------------------------------ */}
        {/* Nutzer                                                        */}
        {/* ------------------------------------------------------------ */}
        <TabsContent value="users" className="mt-6">
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-brand text-xl">{t("admin.users.title")}</CardTitle>
                <p className="text-sm text-muted-foreground">{t("admin.users.sub")}</p>
              </div>
              <div className="relative w-full max-w-xs">
                <Search className="absolute left-3 top-3.5 size-4 text-muted-foreground" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder={t("admin.users.search")}
                  className="pl-9"
                />
              </div>
            </CardHeader>
            <CardContent>
              {usersQ.isLoadingError ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("admin.error.title")}</AlertTitle>
                  <AlertDescription>{t("admin.error.generic")}</AlertDescription>
                </Alert>
              ) : usersQ.isLoading || !usersQ.data ? (
                <p className="text-muted-foreground">{t("common.loading")}</p>
              ) : filteredUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("admin.users.empty")}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {filteredUsers.slice(0, USER_ROWS).map((u) => (
                    <li key={u.id} className="space-y-3 py-4 first:pt-0 last:pb-0">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">{u.displayName || "—"}</p>
                            {u.roles.map((r) => (
                              <Badge key={r} variant="outline">
                                {ROLE_LABELS[r] ?? r}
                              </Badge>
                            ))}
                            {u.verifiedAt ? (
                              <Badge className="gap-1">
                                <ShieldCheck className="size-3" />
                                {t("admin.users.col.verified")} {formatDate(u.verifiedAt, intlLocale)}
                              </Badge>
                            ) : u.pendingVerification ? (
                              <Badge variant="outline" className="border-warning-line text-warning">
                                {u.pendingVerification === "identity" ? "Prüfung angefragt" : "Unterlagen prüfen"}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {[u.businessName, u.city].filter(Boolean).join(", ")}
                            {u.businessName || u.city ? ", " : ""}
                            {t("admin.users.col.joined")} {formatDate(u.createdAt, intlLocale)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                          <div className="flex items-center gap-1 text-sm">
                            <span className="text-muted-foreground">{t("admin.users.col.trust")}</span>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t("admin.users.col.trust")} −5`}
                              disabled={trustMutation.isPending}
                              onClick={() => trustMutation.mutate({ userId: u.id, delta: -5 })}
                            >
                              −
                            </Button>
                            <span className="min-w-6 text-center font-medium tabular-nums">{u.trustScore}</span>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t("admin.users.col.trust")} +5`}
                              disabled={trustMutation.isPending}
                              onClick={() => trustMutation.mutate({ userId: u.id, delta: 5 })}
                            >
                              +
                            </Button>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={verifyMutation.isPending}
                            onClick={() =>
                              verifyMutation.mutate({
                                userId: u.id,
                                verified: !u.verifiedAt,
                              })
                            }
                          >
                            {u.verifiedAt ? (
                              <>
                                <ShieldOff className="mr-1.5 size-3.5" />
                                {t("admin.users.unverify")}
                              </>
                            ) : (
                              <>
                                <ShieldCheck className="mr-1.5 size-3.5" />
                                {t("admin.users.verify")}
                              </>
                            )}
                          </Button>
                          {!u.roles.includes("admin") && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10"
                              disabled={deleteMutation.isPending}
                              onClick={() => {
                                setDeleteReason("");
                                setDeleteTarget({
                                  id: u.id,
                                  displayName: u.displayName || "Unbenannt",
                                });
                              }}
                            >
                              <Trash2 className="mr-1.5 size-3.5" />
                              Löschen
                            </Button>
                          )}
                        </div>
                      </div>
                      {u.youthDetails && (
                        <details className="rounded-lg bg-muted px-3 text-sm">
                          <summary className="min-h-10 cursor-pointer py-2.5 font-medium">Daten zu Kind und Eltern</summary>
                          <div className="space-y-1 pb-3">
                            <p className="break-all">
                              <span className="text-muted-foreground">Konto-E-Mail Kind: </span>
                              {u.youthDetails.childEmail ?? "—"}
                            </p>
                            <p>
                              <span className="text-muted-foreground">Geburtsdatum Kind: </span>
                              {u.youthDetails.birthdate
                                ? formatDate(u.youthDetails.birthdate, intlLocale)
                                : "—"}
                            </p>
                            <p>
                              <span className="text-muted-foreground">Elternteil (Unterlagen): </span>
                              {u.youthDetails.guardianName ?? "—"}
                            </p>
                            <p className="break-all">
                              <span className="text-muted-foreground">Eltern-E-Mail: </span>
                              {u.youthDetails.guardianEmail ?? "—"}
                            </p>
                            {(u.youthDetails.guardianAccountName ||
                              u.youthDetails.guardianAccountEmail) && (
                              <p className="break-all">
                                <span className="text-muted-foreground">Eltern-Konto: </span>
                                {u.youthDetails.guardianAccountName ?? "—"}
                                {u.youthDetails.guardianAccountEmail
                                  ? ` (${u.youthDetails.guardianAccountEmail})`
                                  : ""}
                              </p>
                            )}
                            {u.youthDetails.guardianLinkState && (
                              <p className="text-muted-foreground">
                                Elternkonto: {u.youthDetails.guardianLinkState === "active" ? "verknüpft" : "eingeladen"}
                              </p>
                            )}
                          </div>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {filteredUsers.length > USER_ROWS && (
                <p className="mt-4 text-sm text-muted-foreground">
                  {USER_ROWS} von {filteredUsers.length} Nutzern. Über die Suche erscheinen auch die übrigen.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------ */}
        {/* Aufträge                                                      */}
        {/* ------------------------------------------------------------ */}
        <TabsContent value="gigs" className="mt-6">
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-brand text-xl">{t("admin.gigs.title")}</CardTitle>
                <p className="text-sm text-muted-foreground">{t("admin.gigs.sub")}</p>
              </div>
              <Select
                value={gigStatusFilter}
                onValueChange={(v) => setGigStatusFilter(v as GigStatusFilter)}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("admin.gigs.filter.all")}</SelectItem>
                  {[
                    "draft",
                    "open",
                    "negotiating",
                    "pending_helper",
                    "assigned",
                    "in_progress",
                    "completed",
                    "cancelled",
                  ].map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(`status.${s}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              {gigsQ.isLoadingError ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("admin.error.title")}</AlertTitle>
                  <AlertDescription>{t("admin.error.generic")}</AlertDescription>
                </Alert>
              ) : gigsQ.isLoading || !gigsQ.data ? (
                <p className="text-muted-foreground">{t("common.loading")}</p>
              ) : gigsQ.data.gigs.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("admin.gigs.empty")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("admin.gigs.col.title")}</TableHead>
                        <TableHead className="hidden sm:table-cell">
                          {t("admin.gigs.col.customer")}
                        </TableHead>
                        <TableHead className="hidden md:table-cell">
                          {t("admin.gigs.col.helper")}
                        </TableHead>
                        <TableHead>{t("admin.gigs.col.budget")}</TableHead>
                        <TableHead>{t("admin.gigs.col.status")}</TableHead>
                        <TableHead className="hidden lg:table-cell">
                          {t("admin.gigs.col.negotiations")}
                        </TableHead>
                        <TableHead className="hidden lg:table-cell">
                          {t("admin.gigs.col.escrow")}
                        </TableHead>
                        <TableHead className="hidden xl:table-cell">
                          {t("admin.gigs.col.created")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {gigsQ.data.gigs.map((g) => (
                        <TableRow key={g.id}>
                          <TableCell className="font-medium">{g.title}</TableCell>
                          <TableCell className="hidden text-muted-foreground sm:table-cell">
                            {g.customerName}
                          </TableCell>
                          <TableCell className="hidden text-muted-foreground md:table-cell">
                            {g.helperName ?? "—"}
                          </TableCell>
                          <TableCell>{formatEuros(g.budgetCents, intlLocale)}</TableCell>
                          <TableCell>
                            <Badge variant={statusVariant[g.status] ?? "outline"}>
                              {t(`status.${g.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">
                            {g.negotiationCount}
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">
                            {g.escrowState ? (
                              <Badge variant="outline">{g.escrowState}</Badge>
                            ) : (
                              t("admin.gigs.escrow.none")
                            )}
                          </TableCell>
                          <TableCell className="hidden text-muted-foreground xl:table-cell">
                            {formatDate(g.createdAt, intlLocale)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              {gigsQ.data?.truncated && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Nur die neuesten {gigsQ.data.gigs.length} Aufträge. Ältere erscheinen über den Statusfilter.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------ */}
        {/* Einstellungen                                                 */}
        {/* ------------------------------------------------------------ */}
        <TabsContent value="settings" className="mt-6 space-y-6">
          <SecondStepCard />
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="font-brand text-xl">{t("admin.settings.title")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("admin.settings.sub")}</p>
            </CardHeader>
            <CardContent>
              {settingsQ.isLoadingError ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("admin.error.title")}</AlertTitle>
                  <AlertDescription>{t("admin.error.generic")}</AlertDescription>
                </Alert>
              ) : settingsQ.isLoading || !settingsQ.data ? (
                <p className="text-muted-foreground">{t("common.loading")}</p>
              ) : settingsQ.data.settings.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("admin.settings.empty")}</p>
              ) : (
                <div className="space-y-3">
                  {settingsQ.data.settings.map((s) => {
                    const draft = settingDrafts[s.key] ?? valueToInputString(s.value);
                    const isBoolean = typeof s.value === "boolean";
                    const isDirty = draft !== valueToInputString(s.value);
                    return (
                      <div
                        key={s.key}
                        className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {settingLabels[s.key] ?? s.key}
                          </p>
                          {settingHints[s.key] && (
                            <p className="flex items-start gap-1 text-xs text-muted-foreground">
                              <Info className="mt-0.5 size-3 shrink-0" />
                              {settingHints[s.key]}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {isBoolean ? (
                            <Switch
                              checked={draft === "true"}
                              onCheckedChange={(checked) =>
                                setSettingDrafts((prev) => ({
                                  ...prev,
                                  [s.key]: String(checked),
                                }))
                              }
                            />
                          ) : (
                            <Input
                              value={draft}
                              onChange={(e) =>
                                setSettingDrafts((prev) => ({
                                  ...prev,
                                  [s.key]: e.target.value,
                                }))
                              }
                              className="w-40"
                            />
                          )}
                          <Button
                            size="sm"
                            disabled={!isDirty || saveSettingMutation.isPending}
                            onClick={() =>
                              saveSettingMutation.mutate({
                                key: s.key,
                                value: inputStringToValue(draft, s.value),
                              })
                            }
                          >
                            {t("admin.settings.save")}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ------------------------------------------------------------ */}
        {/* Audit-Log                                                     */}
        {/* ------------------------------------------------------------ */}
        <TabsContent value="youth" className="mt-6">
          <div className="space-y-10">
            <IdentityVerificationAdmin />
            <YouthVerificationAdmin />
          </div>
        </TabsContent>

        <TabsContent value="reports" className="mt-6">
          <ReportsAdmin />
        </TabsContent>

        <TabsContent value="system" className="mt-6">
          <SystemStatusAdmin />
        </TabsContent>

        <TabsContent value="audit" className="mt-6">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="font-brand text-xl">{t("admin.audit.title")}</CardTitle>
              <p className="text-sm text-muted-foreground">{t("admin.audit.sub")}</p>
            </CardHeader>
            <CardContent>
              {auditQ.isLoadingError ? (
                <Alert variant="destructive">
                  <AlertTitle>{t("admin.error.title")}</AlertTitle>
                  <AlertDescription>{t("admin.error.generic")}</AlertDescription>
                </Alert>
              ) : auditQ.isLoading || !auditQ.data ? (
                <p className="text-muted-foreground">{t("common.loading")}</p>
              ) : auditQ.data.entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("admin.audit.empty")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("admin.audit.col.time")}</TableHead>
                        <TableHead>{t("admin.audit.col.admin")}</TableHead>
                        <TableHead>{t("admin.audit.col.action")}</TableHead>
                        <TableHead className="hidden sm:table-cell">
                          {t("admin.audit.col.target")}
                        </TableHead>
                        <TableHead className="hidden md:table-cell">
                          {t("admin.audit.col.metadata")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditQ.data.entries.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell className="whitespace-nowrap text-muted-foreground">
                            {formatDateTime(e.createdAt, intlLocale)}
                          </TableCell>
                          <TableCell className="font-medium">{e.adminName}</TableCell>
                          <TableCell>
                            <code className="text-xs">{e.action}</code>
                          </TableCell>
                          <TableCell className="hidden text-xs text-muted-foreground sm:table-cell">
                            {e.targetType}
                            {e.targetId ? ` (${e.targetId.slice(0, 8)}…)` : ""}
                          </TableCell>
                          <TableCell className="hidden max-w-xs truncate text-xs text-muted-foreground md:table-cell">
                            {e.metadata ? JSON.stringify(e.metadata) : "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteReason("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Profil löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Das Konto von{" "}
              <strong>{deleteTarget?.displayName}</strong> wird unwiderruflich
              gelöscht (inkl. Auth-Zugang). Zugehörige Daten werden per Cascade
              entfernt. Bitte den Grund dokumentieren.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-delete-reason">Löschgrund</Label>
            <Textarea
              id="admin-delete-reason"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder="z. B. Spam-Konto, Nutzerwunsch, Verstoß gegen AGB…"
              rows={3}
              maxLength={500}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteMutation.isPending || deleteReason.trim().length < 3}
              onClick={(e) => {
                e.preventDefault();
                if (!deleteTarget) return;
                deleteMutation.mutate({
                  userId: deleteTarget.id,
                  reason: deleteReason.trim(),
                });
              }}
            >
              {deleteMutation.isPending ? "Löscht…" : "Endgültig löschen"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardShell>
  );
}

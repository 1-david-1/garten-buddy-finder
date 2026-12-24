import { parseEuroToCents } from "@/lib/money";
import { formatEuros } from "@/lib/utils";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import {
  PlusCircle,
  Calendar,
  MapPin,
  Euro,
  Clock,
  ChevronLeft,
} from "lucide-react";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAppNavItems } from "@/lib/use-app-nav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createGig } from "@/lib/gigs.functions";
import { GIG_SAFETY_TEXT } from "@/lib/consent-texts";
import { addressExample, suggestStreets } from "@/lib/address-rules";
import { FREIBURG_CITY_POSTAL_CODES } from "@/lib/freiburg-area";
import { GIG_LIMITS, checkGigPosting, type GigIssue } from "@/lib/gig-quality";
import { GIG_DISTRICTS } from "@/lib/gig-location";
import { berlinDateKey } from "@/lib/berlin-time";
import { SERVICE_TYPES } from "@/lib/service-types";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/create-gig")({
  component: CreateGigPage,
});

const AGE_GROUPS = [
  {
    value: "helper_youth",
    label: "Jugendliche (13–17)",
    desc: "Leichte Arbeit, max. 2 Std./Tag, 08–18 Uhr – Eltern geben jeden Auftrag frei",
  },
  {
    value: "helper_adult",
    label: "Nachbarn (18+)",
    desc: "Gelegenheitshelfer",
  },
  {
    value: "helper_pro",
    label: "Profi-Gärtner",
    desc: "Gewerblich, mit Rechnung",
  },
];

/** Hinweise unter einem Feld, jeweils mit einem Beispiel, wie es richtig aussieht. */
function FieldIssues({ issues }: { issues: GigIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5 text-xs text-destructive" role="alert">
      {issues.map((i) => (
        <li key={i.message}>
          {i.message}
          {i.example ? (
            <>
              {" "}
              Beispiel: <span className="font-medium">„{i.example}“</span>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function CreateGigPage() {
  const navigate = useNavigate();
  const createGigFn = useServerFn(createGig);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [budgetEuros, setBudgetEuros] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [district, setDistrict] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("10:00");
  const [durationHours, setDurationHours] = useState("2");
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [allowedAgeGroups, setAllowedAgeGroups] = useState<string[]>([
    "helper_youth",
    "helper_adult",
    "helper_pro",
  ]);

  // Sofortige Prüfung (gleiche Regeln wie auf dem Server): Freiburg, Adressaufbau, Spam, Preis, Termin
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const durationMinutes = Math.round(parseFloat(durationHours.replace(",", ".")) * 60) || 0;
  const budgetCents = parseEuroToCents(budgetEuros) ?? 0;
  const scheduledIso = (() => {
    if (!scheduledDate) return null;
    const d = new Date(`${scheduledDate}T${scheduledTime}`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  })();
  const check = useMemo(
    () =>
      checkGigPosting({
        title,
        description,
        address,
        postalCode,
        budgetCents,
        durationMinutes,
        scheduledAt: scheduledIso,
      }),
    [title, description, address, postalCode, budgetCents, durationMinutes, scheduledIso],
  );
  const touch = (field: string) => setTouched((t) => ({ ...t, [field]: true }));
  const issuesFor = (field: GigIssue["field"]) =>
    submitted || touched[field] ? check.issues.filter((i) => i.field === field) : [];
  const streetOptions = suggestStreets(address);
  const descriptionLength = description.trim().length;

  const mutation = useMutation({
    mutationFn: () =>
      createGigFn({
        data: {
          title,
          description,
          serviceType,
          budgetCents,
          address,
          postalCode,
          district,
          scheduledAt: scheduledDate
            ? new Date(`${scheduledDate}T${scheduledTime}`).toISOString()
            : null,
          durationMinutes,
          allowedAgeGroups,
          safetyConfirmed,
        },
      }),
    onSuccess: () => {
      toast.success("Auftrag erfolgreich erstellt!");
      navigate({ to: "/my-gigs" });
    },
    onError: (err) => {
      toast.error(
        (err as Error).message || "Fehler beim Erstellen des Auftrags",
      );
    },
  });

  const toggleAgeGroup = (val: string) => {
    setAllowedAgeGroups((prev) =>
      prev.includes(val) ? prev.filter((g) => g !== val) : [...prev, val],
    );
  };

  const { navItems } = useAppNavItems();

  return (
    <DashboardShell
      title="Auftrag erstellen"
      navItems={navItems}
      activeKey="create-gig"
    >
      <div className="flex items-center gap-3 mb-6">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/my-gigs">
            <ChevronLeft className="size-4 mr-1" />
            Zurück
          </Link>
        </Button>
        <div>
          <h1 className="font-brand text-2xl">Neuen Auftrag erstellen</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Beschreibe was du brauchst – Helfer in deiner Nähe machen ein
            Angebot.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Hauptformular */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-glass-border bg-glass backdrop-blur">
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
                  1
                </span>
                Auftragsdetails
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="title" className="text-sm">
                  Titel *
                </Label>
                <Input
                  id="title"
                  placeholder="z. B. Hecke schneiden im Garten (ca. 8 m)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => touch("title")}
                  maxLength={GIG_LIMITS.titleMax}
                  className="mt-1"
                  required
                />
                <FieldIssues issues={issuesFor("title")} />
              </div>

              <div>
                <Label htmlFor="serviceType" className="text-sm">
                  Leistungsart *
                </Label>
                <Select value={serviceType} onValueChange={setServiceType}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Wähle eine Kategorie" />
                  </SelectTrigger>
                  <SelectContent>
                    {SERVICE_TYPES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {["heckenschnitt", "gartendesign", "bewässerung"].includes(serviceType) && (
                  <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-relaxed">
                    <strong>Hinweis für Jugendliche als Helfer:</strong> Diese Tätigkeit ist mit ausdrücklicher Zustimmung
                    der Eltern möglich – nur bei leichter Handarbeit (bei Heckenschnitt: niedrige Hecke ohne Leiter, ca.
                    bis 1,5 m, Handschere oder leichte Akku-/Elektro-Heckenschere). Nennst du in Titel oder Beschreibung ein
                    sehr gefährliches Gerät (z. B. Motor-/Kettensäge, Bagger) oder eine Leiter, wird der Auftrag
                    Jugendlichen nicht angezeigt.
                  </p>
                )}
                {serviceType === "baumpflege" && (
                  <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs leading-relaxed">
                    Baumpflege (Klettern, Sägen, Arbeiten in der Höhe) wird Jugendlichen nicht vermittelt.
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="description" className="text-sm">
                  Beschreibung *
                </Label>
                <Textarea
                  id="description"
                  placeholder="Beschreibe genau, was zu tun ist: Größe der Fläche, Besonderheiten, vorhandenes Werkzeug … Beispiel: Die Hecke (ca. 8 m lang, 1,2 m hoch) soll zurückgeschnitten werden. Akku-Heckenschere ist vorhanden."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() => touch("description")}
                  maxLength={GIG_LIMITS.descriptionMax}
                  className="mt-1 min-h-[100px]"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {descriptionLength < GIG_LIMITS.descriptionMin
                    ? `Noch mindestens ${GIG_LIMITS.descriptionMin - descriptionLength} Zeichen. `
                    : ""}
                  Bitte keine Telefonnummern, E-Mail-Adressen oder Links – Kontakt läuft sicher über den Chat.
                </p>
                <FieldIssues issues={issuesFor("description")} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-glass-border bg-glass backdrop-blur">
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
                  2
                </span>
                Ort & Termin
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="address"
                    className="text-sm flex items-center gap-1"
                  >
                    <MapPin className="size-3" /> Straße und Hausnummer *
                  </Label>
                  <Input
                    id="address"
                    list="street-suggestions"
                    autoComplete="street-address"
                    placeholder={addressExample(0)}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onBlur={() => touch("address")}
                    className="mt-1"
                  />
                  <datalist id="street-suggestions">
                    {streetOptions.map((street) => (
                      <option key={street} value={street} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Zum Beispiel „{addressExample(0)}“, „{addressExample(1)}“ oder „{addressExample(2)}“. Ort ist immer
                    Freiburg im Breisgau; Zusätze wie „2. OG“ bitte in die Beschreibung. Die genaue Adresse ist nicht
                    öffentlich.
                  </p>
                  <FieldIssues issues={issuesFor("address")} />
                  {(submitted || touched.address) && check.warnings.length > 0 && check.address.issues.length === 0 && (
                    <p className="mt-1 text-xs text-amber-600">{check.warnings[0]}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="postalCode" className="text-sm">
                    Postleitzahl *
                  </Label>
                  <Input
                    id="postalCode"
                    list="plz-list"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    placeholder="79102"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, ""))}
                    onBlur={() => touch("postalCode")}
                    className="mt-1"
                  />
                  <datalist id="plz-list">
                    {FREIBURG_CITY_POSTAL_CODES.map((plz) => (
                      <option key={plz} value={plz} />
                    ))}
                  </datalist>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Aufträge sind aktuell nur in Freiburg im Breisgau möglich (79098 bis 79117).
                  </p>
                  <FieldIssues issues={issuesFor("postalCode")} />
                </div>
              </div>

              <div>
                <Label htmlFor="district" className="text-sm">
                  Stadtteil (öffentlich sichtbar) *
                </Label>
                <Select value={district} onValueChange={setDistrict}>
                  <SelectTrigger id="district" className="mt-1 sm:max-w-xs">
                    <SelectValue placeholder="Stadtteil wählen" />
                  </SelectTrigger>
                  <SelectContent>
                    {GIG_DISTRICTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">
                  Helfer sehen nur Freiburg und diesen Stadtteil. Straße, Hausnummer und Postleitzahl bleiben verborgen,
                  bis ein Helfer den Auftrag angenommen hat – danach sieht sie nur dieser Helfer.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label
                    htmlFor="scheduledDate"
                    className="text-sm flex items-center gap-1"
                  >
                    <Calendar className="size-3" /> Wunschtermin
                  </Label>
                  <Input
                    id="scheduledDate"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="mt-1"
                    min={berlinDateKey(new Date())}
                  />
                </div>
                <div>
                  <Label htmlFor="scheduledTime" className="text-sm">
                    Uhrzeit
                  </Label>
                  <Input
                    id="scheduledTime"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>

              <div>
                <Label
                  htmlFor="durationHours"
                  className="text-sm flex items-center gap-1"
                >
                  <Clock className="size-3" /> Voraussichtliche Dauer (Stunden)
                </Label>
                <Select value={durationHours} onValueChange={setDurationHours}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["1", "1.5", "2", "2.5", "3", "4", "5", "6", "8"].map(
                      (h) => (
                        <SelectItem key={h} value={h}>
                          {h} Stunden
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border-glass-border bg-glass backdrop-blur">
            <CardHeader>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground font-bold">
                  3
                </span>
                Budget & Helfer
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label
                  htmlFor="budget"
                  className="text-sm flex items-center gap-1"
                >
                  <Euro className="size-3" /> Maximalbudget (€) *
                </Label>
                <div className="relative mt-1">
                  <Euro className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    id="budget"
                    type="number"
                    placeholder="25"
                    min="5"
                    step="1"
                    value={budgetEuros}
                    onChange={(e) => setBudgetEuros(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Helfer können auch niedrigere Angebote machen.
                </p>
              </div>

              <div>
                <Label className="text-sm">Erlaubte Helfertypen</Label>
                <div className="mt-2 space-y-3">
                  {AGE_GROUPS.map((ag) => (
                    <div key={ag.value} className="flex items-start gap-3">
                      <Checkbox
                        id={ag.value}
                        checked={allowedAgeGroups.includes(ag.value)}
                        onCheckedChange={() => toggleAgeGroup(ag.value)}
                        className="mt-0.5"
                      />
                      <div>
                        <label
                          htmlFor={ag.value}
                          className="text-sm font-medium cursor-pointer leading-none"
                        >
                          {ag.label}
                        </label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ag.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Seitenleiste */}
        <div className="space-y-4">
          <Card className="border-primary/30 bg-primary/5 backdrop-blur sticky top-24">
            <CardContent className="pt-5 space-y-4">
              <h3 className="font-semibold text-sm">Zusammenfassung</h3>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Titel</span>
                  <span className="font-medium truncate max-w-[140px]">
                    {title || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Leistung</span>
                  <span className="font-medium">
                    {SERVICE_TYPES.find((s) => s.value === serviceType)
                      ?.label || "—"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Stadtteil</span>
                  <span className="font-medium">{district || "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Termin</span>
                  <span className="font-medium">
                    {scheduledDate
                      ? new Date(scheduledDate).toLocaleDateString("de-DE")
                      : "Flexibel"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Dauer</span>
                  <span className="font-medium">{durationHours} Std.</span>
                </div>
                <div className="flex justify-between border-t border-primary/20 pt-2">
                  <span className="text-muted-foreground">Maximalbudget</span>
                  <span className="font-bold text-primary">
                    {budgetCents > 0 ? formatEuros(budgetCents) : "—"}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-glass-border p-3">
                <Checkbox
                  id="gig-safety-confirmed"
                  checked={safetyConfirmed}
                  onCheckedChange={(v) => setSafetyConfirmed(v === true)}
                  className="mt-0.5"
                />
                <label htmlFor="gig-safety-confirmed" className="text-xs leading-relaxed">
                  {GIG_SAFETY_TEXT}
                </label>
              </div>

              <FieldIssues issues={[...issuesFor("budget"), ...issuesFor("scheduledAt")]} />
              <Button
                className="w-full"
                onClick={() => {
                  setSubmitted(true);
                  if (!check.ok) {
                    toast.error("Bitte prüfe die markierten Angaben.");
                    return;
                  }
                  mutation.mutate();
                }}
                disabled={
                  mutation.isPending ||
                  !safetyConfirmed ||
                  !title.trim() ||
                  !serviceType ||
                  !budgetEuros ||
                  !address.trim() ||
                  postalCode.length !== 5 ||
                  !district ||
                  allowedAgeGroups.length === 0
                }
              >
                {mutation.isPending ? (
                  "Wird erstellt…"
                ) : (
                  <>
                    <PlusCircle className="size-4 mr-2" />
                    Auftrag veröffentlichen
                  </>
                )}
              </Button>

              <p className="text-[11px] text-muted-foreground text-center">
                Der Auftrag ist sofort sichtbar. Du kannst ihn jederzeit
                zurückziehen.
              </p>
            </CardContent>
          </Card>

          <Card className="border-glass-border bg-glass backdrop-blur">
            <CardContent className="pt-4 space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Plattform-Schutz
              </p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">✓</span>
                  Kostenlos – keine Gebühren
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">✓</span>
                  Jugendliche: Eltern-Freigabe für jeden Auftrag
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">✓</span>
                  Automatische Zeitgrenzen für Jugendliche
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">✓</span>
                  Bewertungssystem nach Abschluss
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">⏳</span>
                  Geplant: Bezahlung über einen zugelassenen Zahlungsdienst
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-primary mt-0.5">⏳</span>
                  Bald: §35a-Rechnung
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}

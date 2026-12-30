import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { checkName } from "@/lib/sanitize";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { completeOnboarding, getMyRoles } from "@/lib/roles.functions";
import { FREIBURG_AREA_ERROR, isWithinFreiburgArea } from "@/lib/freiburg-area";
import { useAuth } from "@/lib/auth";
import { writeTourState } from "@/lib/app-tour";
import { useI18n } from "@/lib/i18n";
import { addressOf } from "@/lib/address";
import { AddressChoice, saveAddress } from "@/components/address-choice";
import { SiteNav } from "@/components/site-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Role = "customer" | "helper_youth" | "helper_adult" | "helper_pro";
type SignupRole = "helper" | "customer" | "guardian" | undefined;

export const Route = createFileRoute("/_authenticated/onboarding")({
  component: Onboarding,
});

/** „Mia Keller“ -> „Mia K.“ */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? name.trim() : `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

function Onboarding() {
  const { t, tm, locale, address, setAddress } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const submit = useServerFn(completeOnboarding);
  const getRoles = useServerFn(getMyRoles);

  // Bei der Registrierung wurde bereits "Helfer" oder "Kunde" gewählt
  // (gespeichert in user_metadata.signup_role) - das übernehmen wir hier,
  // statt die Wahl erneut abzufragen.
  const signupRole = user?.user_metadata?.signup_role as SignupRole;

  const rolesQuery = useQuery({ queryKey: ["my-roles"], queryFn: () => getRoles() });

  useEffect(() => {
    if (rolesQuery.data?.roles?.length) {
      navigate({ to: "/dashboard" });
    } else if (signupRole === "guardian") {
      // Eltern-Konto: keine Helfer-/Kunden-Rolle nötig
      navigate({ to: "/eltern" });
    }
  }, [rolesQuery.data, navigate, signupRole]);

  const [role, setRole] = useState<Role | null>(null);
  // Nach der Wahl wechselt der ganze Inhalt: Tastatur und Screenreader machen bei der Überschrift weiter.
  const title = useRef<HTMLHeadingElement>(null);
  const shownRole = useRef<Role | null>(null);
  useEffect(() => {
    if (shownRole.current !== role) title.current?.focus();
    shownRole.current = role;
  }, [role]);
  // "Zurück" zeigt alle Möglichkeiten: Wer sich bei der Registrierung vertan hat, kann es hier noch richtigstellen.
  const [chooseAgain, setChooseAgain] = useState(false);

  // Kunden brauchen keine weitere Auswahl - direkt weiter zum Profil-Formular.
  useEffect(() => {
    if (signupRole === "customer" && !role && !chooseAgain) {
      setRole("customer");
    }
  }, [signupRole, role, chooseAgain]);

  // Der Name aus der Registrierung (oder von Google) ist schon bekannt und muss nicht noch einmal getippt werden.
  const knownName = String(user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? "");
  // Bei Jugendlichen schlagen wir den Nachnamen abgekürzt vor, denn das Profil ist für andere sichtbar.
  useEffect(() => {
    if (!role || !knownName) return;
    const short = shortName(knownName);
    const suggestion = role === "helper_youth" ? short : knownName;
    setForm((f) =>
      f.displayName === "" || f.displayName === knownName || f.displayName === short
        ? { ...f, displayName: suggestion }
        : f,
    );
  }, [knownName, role]);

  const [form, setForm] = useState({
    displayName: "",
    city: "",
    postalCode: "",
    birthdate: "",
    businessName: "",
    vatId: "",
    guardianEmail: "",
  });
  const [error, setError] = useState<string | null>(null);
  // Über Google angemeldet: Dort wurde noch nicht nach der Anrede gefragt.
  const askAddress = locale === "de" && !addressOf(user?.user_metadata);

  const mut = useMutation({
    mutationFn: (payload: Parameters<typeof submit>[0]) => submit(payload),
    onSuccess: async () => {
      // Scheitert nur das, soll niemand hier festhängen: Die Anrede steht auch im Profil.
      if (askAddress && address) void saveAddress(address).catch((e) => console.warn("[address]", e));
      // Auf der Übersicht fragen wir einmal, ob jemand durch die App geführt werden möchte.
      if (user) writeTourState(user.id, "offer");
      // Sonst kennt die Übersicht die neue Rolle noch nicht und schickt wieder hierher.
      await queryClient.invalidateQueries({ queryKey: ["my-roles"] });
      navigate({ to: "/dashboard" });
    },
    onError: (e) => setError((e as Error).message),
  });

  // Wer sich als "Helfer" registriert hat, sieht nur die Helfer-Abstufungen.
  // Wer sich als "Kunde" registriert hat, überspringt diese Auswahl (s.o.).
  // Ohne bekannten signup_role (Altfall/Fallback) zeigen wir weiterhin alle 4.
  const roles: { key: Role }[] =
    signupRole === "helper" && !chooseAgain
      ? [{ key: "helper_youth" }, { key: "helper_adult" }, { key: "helper_pro" }]
      : signupRole === "customer" && !chooseAgain
        ? [{ key: "customer" }]
        : [
            { key: "customer" },
            { key: "helper_youth" },
            { key: "helper_adult" },
            { key: "helper_pro" },
          ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteNav />
      <main className="mx-auto max-w-xl px-4 py-10 sm:py-12">
        <h1 ref={title} tabIndex={-1} className="font-brand text-3xl outline-none">{role ? t("onboarding.titleForm") : t("onboarding.title")}</h1>
        {!rolesQuery.isLoading && (
          <p className="mt-2 text-muted-foreground">
            {role ? t(`onboarding.role.${role}`) : t("onboarding.once")}
          </p>
        )}

        {rolesQuery.isLoading ? (
          <p className="mt-6 text-muted-foreground">{t("common.loading")}</p>
        ) : !role ? (
          <div className="mt-6 space-y-3">
            {roles.map((r) => (
              <button
                key={r.key}
                onClick={() => setRole(r.key)}
                className="flex w-full items-center gap-4 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary sm:p-5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`onboarding.role.${r.key}`)}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {t(`onboarding.role.${r.key}.desc`)}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        ) : (
          <form
            className="mt-6 space-y-5 rounded-xl border border-border bg-card p-5 sm:p-6"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              if (askAddress && !address) return setError(t("address.missing"));
              // Namen streng prüfen (Positivliste), damit kein Code im Anzeigenamen landet.
              const name = checkName(form.displayName, "displayName");
              if (!name.ok) return setError(name.error);
              const cityRequired = role === "customer";
              const city = form.city.trim()
                ? checkName(form.city, "city")
                : cityRequired
                  ? ({ ok: false as const, error: "Bitte gib deine Stadt an (Freiburg oder Umgebung)." })
                  : null;
              if (city && !city.ok) return setError(city.error);
              if (role === "customer" && !isWithinFreiburgArea(form.postalCode)) {
                return setError(FREIBURG_AREA_ERROR);
              }
              const business = form.businessName.trim() ? checkName(form.businessName, "businessName") : null;
              if (business && !business.ok) return setError(business.error);
              mut.mutate({
                data: {
                  role,
                  displayName: name.value,
                  city: city?.ok ? city.value : null,
                  postalCode: form.postalCode || null,
                  birthdate: form.birthdate || null,
                  businessName: business?.ok ? business.value : null,
                  vatId: form.vatId || null,
                  guardianEmail: form.guardianEmail || null,
                  language: locale,
                },
              });
            }}
          >
            {askAddress && <AddressChoice value={address} onChange={setAddress} />}
            <Field
              label={t("onboarding.displayName")}
              value={form.displayName}
              onChange={(v) => setForm({ ...form, displayName: v })}
              hint={t("onboarding.displayName.hint")}
              autoComplete="name"
              required
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={t("onboarding.city")}
                value={form.city}
                onChange={(v) => setForm({ ...form, city: v })}
                autoComplete="address-level2"
                required={role === "customer"}
                placeholder={role === "customer" ? "Freiburg" : undefined}
              />
              <Field
                label={t("onboarding.postal")}
                value={form.postalCode}
                onChange={(v) => setForm({ ...form, postalCode: v })}
                autoComplete="postal-code"
                inputMode="numeric"
                required={role === "customer"}
                placeholder={role === "customer" ? "79100" : undefined}
              />
            </div>
            {role === "customer" && (
              <p className="text-sm text-muted-foreground">{t("onboarding.area.hint")}</p>
            )}
            {(role === "helper_youth" || role === "helper_adult" || role === "helper_pro") && (
              <Field
                label={t("onboarding.birthdate")}
                type="date"
                value={form.birthdate}
                onChange={(v) => setForm({ ...form, birthdate: v })}
                autoComplete="bday"
                required
              />
            )}
            {role === "helper_youth" && (
              <Field
                label={t("onboarding.guardianEmail")}
                type="email"
                value={form.guardianEmail}
                onChange={(v) => setForm({ ...form, guardianEmail: v })}
                hint={t("onboarding.guardianEmail.hint")}
              />
            )}
            {role === "helper_pro" && (
              <>
                <Field
                  label={t("onboarding.businessName")}
                  value={form.businessName}
                  onChange={(v) => setForm({ ...form, businessName: v })}
                  required
                />
                <Field
                  label={t("onboarding.vatId")}
                  value={form.vatId}
                  onChange={(v) => setForm({ ...form, vatId: v })}
                  required
                />
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {tm(error)}
              </p>
            )}
            <div className="flex justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setChooseAgain(true);
                  setError(null);
                  setRole(null);
                }}
              >
                {t("onboarding.back")}
              </Button>
              <Button type="submit" disabled={mut.isPending}>
                {mut.isPending ? t("common.loading") : t("onboarding.submit")}
              </Button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
  placeholder,
  hint,
  autoComplete,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  autoComplete?: string;
  inputMode?: "numeric";
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-describedby={hint ? `${id}-hint` : undefined}
        type={type}
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1"
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

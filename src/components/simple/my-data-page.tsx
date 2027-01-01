import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { AddressCard } from "@/components/address-choice";
import {
  EMPTY_JOB_ADDRESS,
  isJobAddressComplete,
  type JobAddress,
} from "@/components/booking/job-address-fields";
import {
  SAVED_ADDRESS_KEY,
  useSaveAddress,
  useSavedAddress,
} from "@/components/booking/saved-address";
import { AddressFields } from "@/components/simple/address-fields";
import { goToFirstMissing, Missing, Tick } from "@/components/simple/form-parts";
import { PageTitle } from "@/components/simple/pages";
import {
  AskFirst,
  BigButton,
  cardClass,
  fieldClass,
  problemText,
  Section,
  useNotice,
} from "@/components/simple/simple-parts";
import { useUnsaved } from "@/components/simple/unsaved";
import {
  deleteMyAccount,
  getMyProfile,
  updateNotificationPrefs,
  updateProfile,
} from "@/lib/profile.functions";
import { checkName } from "@/lib/sanitize";
import { deleteSavedAddress } from "@/lib/saved-address.functions";
import type { SimpleRole } from "@/lib/simple-choice";
import type { SimpleTarget } from "@/lib/simple-view";
import { cn } from "@/lib/utils";
import type { VerificationStatus } from "@/lib/verification-status";
import { useI18n } from "@/lib/i18n";

const card = cn(cardClass, "space-y-5 p-5 sm:p-7");

/** Alles, was man über sich selbst ändern kann. */
export function MyDataPage({
  role = "employer",
  status,
  statusFailed,
  go,
  onDeleted,
}: {
  role?: SimpleRole;
  status: VerificationStatus | undefined;
  /** Ließ sich nicht laden. Die Meldung mit „Noch einmal versuchen“ steht dann schon über der Seite. */
  statusFailed: boolean;
  go: (target: SimpleTarget) => void;
  /** Das Konto gibt es nicht mehr: abmelden und zur Startseite */
  onDeleted: () => void;
}) {
  const { t, locale } = useI18n();
  const profileFn = useServerFn(getMyProfile);
  const query = useQuery({ queryKey: ["my-profile"], queryFn: () => profileFn() });
  const me = query.data;

  return (
    <div className="space-y-12">
      <PageTitle
        title={t("app.simpleView.myData")}
        text={t("app.simpleView.myDataText")}
      />
      {!me ? (
        <div className={card}>
          <p className="text-xl">
            {query.isLoading
              ? t("app.common.loading")
              : t("app.profile.theProfileCouldntBeLoaded")}
          </p>
          {!query.isLoading && (
            <BigButton onClick={() => void query.refetch()}>
              {t("app.common.tryAgain")}
            </BigButton>
          )}
        </div>
      ) : (
        <>
          <NameSection
            name={me.profile.display_name ?? ""}
            email={me.email}
            checked={!!me.profile.verified_at}
          />
          {role === "employer" && <AddressSection />}
          {!statusFailed && <Section title={t("app.simpleView.idTitle")}>
            <div className={card}>
              <p className="text-xl">
                {t(
                  status === "verified"
                    ? "app.simpleView.idVerified"
                    : status === "in_review"
                      ? "app.simpleView.wereCheckingYourIdRight"
                      : status === "suspended"
                        ? "app.simpleView.suspended"
                        : status
                          ? "app.simpleView.yourIdIsStillMissing"
                          : "app.simpleView.oneMoment",
                )}
              </p>
              {status && !["verified", "in_review", "suspended"].includes(status) && (
                <BigButton onClick={() => go({ seite: "ausweis" })}>
                  {t("app.idCheck.start")}
                </BigButton>
              )}
            </div>
          </Section>}
          {/* „Du“ oder „Sie“ gibt es nur auf Deutsch. */}
          {locale === "de" && (
            <Section title={t("app.simpleView.addressForm")}>
              <div className="[&_button>span]:text-xl [&_button>span+span]:text-lg [&_button]:min-h-16 [&_div]:rounded-3xl [&_legend]:text-xl [&_p]:text-lg">
                <AddressCard />
              </div>
            </Section>
          )}
          {/* Mails an Eltern betreffen Freigaben und die Sicherheit des Kindes. Die lassen sich nicht abschalten. */}
          {role !== "guardian" && <MailSection helper={role === "helper"} prefs={me.profile.notification_prefs} />}
          {role !== "guardian" && !me.roles.includes("admin") && <DeleteSection onDeleted={onDeleted} />}
        </>
      )}
    </div>
  );
}

function NameSection({
  name,
  email,
  checked,
}: {
  name: string;
  email: string | undefined;
  /** Ausweis schon geprüft: Ein neuer Name muss neu geprüft werden. */
  checked: boolean;
}) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const updateFn = useServerFn(updateProfile);
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (displayName: string) => updateFn({ data: { displayName } }),
    onSuccess: () => {
      setDraft(null);
      notify({ tone: "good", text: t("app.simpleView.nameSaved") });
      void queryClient.invalidateQueries();
    },
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
  });
  useUnsaved("name", draft !== null && draft !== name && !save.isPending && !save.isSuccess);

  return (
    <Section title={t("app.simpleView.name")}>
      <div className={card}>
        {draft === null ? (
          <>
            <p className="break-words text-xl">
              <strong>{name || t("app.profile.nameNotSet")}</strong>
              {email && (
                <>
                  <br />
                  {email}
                </>
              )}
            </p>
            <BigButton
              look="plain"
              onClick={() => {
                save.reset();
                setProblem(null);
                setDraft(name);
              }}
            >
              <Pencil aria-hidden className="size-6" />
              {t("app.simpleView.changeName")}
            </BigButton>
          </>
        ) : (
          <form
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (save.isPending) return;
              const result = checkName(draft, "displayName");
              setProblem(result.ok ? null : tm(result.error));
              if (!result.ok) goToFirstMissing(e.currentTarget);
              else if (result.value === name) setDraft(null);
              else save.mutate(result.value);
            }}
          >
            <Missing id="name-problem">{problem}</Missing>
            <label className="block text-xl">
              {t("app.simpleView.nameField")}
              <input
                value={draft}
                maxLength={60}
                autoComplete="name"
                aria-invalid={!!problem}
                aria-describedby={problem ? "name-problem" : undefined}
                onChange={(e) => setDraft(e.target.value)}
                className={cn(fieldClass, "mt-2")}
              />
            </label>
            {checked && (
              <p className="text-lg font-semibold text-warning">
                {t("app.profile.ifYouChangeYourName")}
              </p>
            )}
            <SaveRow pending={save.isPending} onCancel={() => setDraft(null)} />
          </form>
        )}
      </div>
    </Section>
  );
}

function SaveRow({
  pending,
  onCancel,
}: {
  pending: boolean;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
      <BigButton type="submit" disabled={pending}>
        {pending ? t("app.common.saving") : t("app.common.save")}
      </BigButton>
      <BigButton look="plain" disabled={pending} onClick={onCancel}>
        {t("app.common.cancel")}
      </BigButton>
    </div>
  );
}

function AddressSection() {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const query = useSavedAddress();
  const saveFn = useSaveAddress();
  const deleteFn = useServerFn(deleteSavedAddress);
  const [draft, setDraft] = useState<JobAddress | null>(null);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const onError = (e: unknown) =>
    notify({ tone: "bad", text: problemText(e, t, tm) });
  const save = useMutation({
    mutationFn: saveFn,
    onSuccess: () => {
      setDraft(null);
      notify({ tone: "good", text: t("app.savedAddress.saved") });
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: () => deleteFn(),
    onSuccess: () =>
      notify({ tone: "good", text: t("app.savedAddress.deleted") }),
    onError,
    onSettled: () => {
      setAsking(false);
      void queryClient.invalidateQueries({ queryKey: SAVED_ADDRESS_KEY });
    },
  });
  const saved = query.data?.address ?? null;
  useUnsaved("adresse", !!draft && draft !== saved && draft !== EMPTY_JOB_ADDRESS && !save.isPending && !save.isSuccess);
  if (query.isLoading || query.data?.available === false) return null;

  return (
    <Section title={t("app.savedAddress.title")}>
      <div className={card}>
        {!query.data ? (
          <>
            <p className="text-xl text-destructive">
              {t("app.savedAddress.loadFailed")}
            </p>
            <BigButton look="plain" onClick={() => void query.refetch()}>
              {t("app.common.tryAgain")}
            </BigButton>
          </>
        ) : draft ? (
          <form
            noValidate
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (save.isPending) return;
              setTried(true);
              if (isJobAddressComplete(draft)) save.mutate(draft);
              else goToFirstMissing(e.currentTarget);
            }}
          >
            <Missing>
              {tried && !isJobAddressComplete(draft)
                ? t("app.common.pleaseFillInStreetHouse")
                : null}
            </Missing>
            <AddressFields
              place={draft}
              onChange={setDraft}
              hint={t("app.savedAddress.private")}
            />
            <SaveRow pending={save.isPending} onCancel={() => setDraft(null)} />
          </form>
        ) : (
          <>
            <p className="break-words text-xl">
              {saved ? (
                <strong>
                  {saved.address}, {saved.postalCode} Freiburg
                  {saved.district && ` (${saved.district})`}
                </strong>
              ) : (
                t("app.savedAddress.none")
              )}
            </p>
            <p className="text-lg text-muted-foreground">
              {t("app.savedAddress.text")}
            </p>
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
              <BigButton
                look="plain"
                onClick={() => {
                  save.reset();
                  setTried(false);
                  setDraft(saved ?? EMPTY_JOB_ADDRESS);
                }}
              >
                <Pencil aria-hidden className="size-6" />
                {t(saved ? "app.savedAddress.change" : "app.savedAddress.add")}
              </BigButton>
              {saved && (
                <BigButton look="danger" onClick={() => setAsking(true)}>
                  <Trash2 aria-hidden className="size-6" />
                  {t("app.savedAddress.delete")}
                </BigButton>
              )}
            </div>
          </>
        )}
      </div>
      <AskFirst
        open={asking}
        title={t("app.simpleView.deleteAddressTitle")}
        text={t("app.simpleView.deleteAddressText")}
        yes={t("app.savedAddress.delete")}
        danger
        pending={remove.isPending}
        onYes={() => remove.mutate()}
        onClose={() => setAsking(false)}
      />
    </Section>
  );
}

function MailSection({ helper, prefs }: { helper: boolean; prefs: unknown }) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const queryClient = useQueryClient();
  const prefsFn = useServerFn(updateNotificationPrefs);
  const now = (prefs ?? {}) as Record<string, boolean | undefined>;
  const save = useMutation({
    mutationFn: (data: {
      enabled?: boolean;
      newBid?: boolean;
      bidUpdates?: boolean;
      gigUpdates?: boolean;
    }) => prefsFn({ data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["my-profile"] }),
    onError: (e) => notify({ tone: "bad", text: problemText(e, t, tm) }),
  });
  // Solange gespeichert wird, gilt schon das neue Häkchen.
  const next = save.isPending ? save.variables : {};
  const enabled = next.enabled ?? now.enabled ?? true;

  return (
    <Section title={t("app.simpleView.mails")}>
      <div className={card}>
        <Tick
          checked={enabled}
          disabled={save.isPending}
          onChange={(on) => save.mutate({ enabled: on })}
        >
          {t("app.simpleView.mailsOn")}
        </Tick>
        {enabled ? (
          <>
            <Tick
              checked={next.newBid ?? now.new_bid ?? true}
              disabled={save.isPending}
              onChange={(on) => save.mutate({ newBid: on })}
            >
              {t(helper ? "app.simpleHelper.mailsRequests" : "app.simpleView.mailsOffers")}
            </Tick>
            {helper && (
              <Tick
                checked={next.bidUpdates ?? now.bid_updates ?? true}
                disabled={save.isPending}
                onChange={(on) => save.mutate({ bidUpdates: on })}
              >
                {t("app.simpleHelper.mailsPrices")}
              </Tick>
            )}
            <Tick
              checked={next.gigUpdates ?? now.gig_updates ?? true}
              disabled={save.isPending}
              onChange={(on) => save.mutate({ gigUpdates: on })}
            >
              {t("app.simpleView.mailsJobs")}
            </Tick>
          </>
        ) : (
          <p className="text-lg font-semibold text-warning">
            {t("app.simpleView.mailsOffHint")}
          </p>
        )}
      </div>
    </Section>
  );
}

function DeleteSection({ onDeleted }: { onDeleted: () => void }) {
  const { t, tm } = useI18n();
  const notify = useNotice();
  const deleteFn = useServerFn(deleteMyAccount);
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { reason: "" } }),
    onSuccess: onDeleted,
    onError: (e) => {
      setAsking(false);
      notify({ tone: "bad", text: problemText(e, t, tm) });
    },
  });
  return (
    <Section title={t("app.profile.deleteAccount")}>
      <div className={card}>
        <p className="text-xl">{t("app.simpleView.deleteText")}</p>
        <BigButton look="danger" onClick={() => setAsking(true)}>
          <Trash2 aria-hidden className="size-6" />
          {t("app.profile.deleteAccount")}
        </BigButton>
      </div>
      <AskFirst
        open={asking}
        title={t("app.profile.reallyDeleteYourAccount")}
        text={t("app.simpleView.deleteAsk")}
        yes={t("app.simpleView.deleteYes")}
        danger
        pending={remove.isPending}
        onYes={() => remove.mutate()}
        onClose={() => setAsking(false)}
      >
        <p className="text-muted-foreground">{t("app.profile.deletionRecord")}</p>
      </AskFirst>
    </Section>
  );
}

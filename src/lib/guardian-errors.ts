/** Fehler bei einer Entscheidung der Eltern als verständlicher Satz, in der normalen wie in der einfachen Ansicht. */
const TEXTS: [code: string, key: string][] = [
  ["job_changed", "app.parents.theJobHasChangedSince"],
  ["guardian_not_verified", "app.parents.pleaseHaveYourParentAccount"],
  ["job_already_started", "app.parents.theJobIsAlreadyIn"],
  ["expired", "app.parents.theRequestHasExpiredYour"],
  ["already_decided", "app.parents.thisRequestHasAlreadyBeen"],
  ["activity_check_required", "app.parents.thisActivityNeedsYourExplicit"],
  ["offer_changed", "app.parents.theListingHasChangedSince"],
  ["offer_gone", "app.parents.theListingOrJobIs"],
  ["bid_not_allowed", "app.parents.bidNotAllowed"],
  ["account_paused", "app.parents.theAccountIsPausedPlease"],
  ["forbidden", "app.parents.youDontHavePermissionTo"],
];

export function decisionError(e: unknown, t: (key: string) => string): string {
  const message = e instanceof Error ? e.message : "";
  return t(TEXTS.find(([code]) => message.includes(code))?.[1] ?? "app.parents.thatDidntWorkPleaseTry");
}

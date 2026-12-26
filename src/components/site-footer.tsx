import DoodleCrewFooter, { type CrewMember, type DoodleKind, type FooterColumn } from "@/components/ui/doodle-crew-footer";
import { useI18n } from "@/lib/i18n";

/**
 * Gemeinsame Fußzeile für Startseite und öffentliche Informationsseiten ("Doodle Crew").
 * Hell: Butterblume als Papier mit dunkler Tinte. Dunkel: Nachtgrün mit heller Tinte. Farben in styles.css (--footer-*).
 */
const PALETTE = { background: "var(--footer-paper)", ink: "var(--footer-ink)", accent: "var(--footer-accent)" };
const DISPLAY_FONT = '"Bricolage Grotesque", "Arial Black", "Helvetica Neue", Arial, sans-serif';
const TEXT_FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
const DOODLES: DoodleKind[] = ["heart", "star", "sparkle", "sandwich", "star", "heart", "plane"];

// Wortmarke GREENMATCH: G0 R1 E2 E3 N4 M5 A6 T7 C8 H9
function crewFor(t: (key: string) => string): CrewMember[] {
  return [
    { kind: "yeti", letter: 0, seat: "front", offset: -0.32, name: "Bruno", says: t("lp.footer.yeti") },
    { kind: "bird", letter: 1, seat: "top", offset: 0.02, name: "Pip", says: t("lp.footer.bird") },
    { kind: "mushroom", letter: 3, seat: "front", offset: 0.12, scale: 0.95, name: "Morel", says: t("lp.footer.mushroom") },
    { kind: "kid", letter: 5, seat: "top", offset: -0.05, name: "Juno", says: t("lp.footer.kid") },
    { kind: "cat", letter: 8, seat: "front", offset: 0.42, flip: true, name: "Patch", says: t("lp.footer.cat") },
  ];
}

export function SiteFooter() {
  const { t } = useI18n();

  const columns: FooterColumn[] = [
    {
      title: t("lp.footer.explore"),
      links: [
        { label: t("nav.how"), href: "/#how" },
        { label: t("nav.helpers"), href: "/#helpers" },
        { label: t("nav.trust"), href: "/#safety" },
        { label: t("nav.faq"), href: "/#faq" },
      ],
    },
    {
      title: t("app.common.trust"),
      links: [
        { label: t("lp.footer.verm"), href: "/vermittler" },
        { label: t("lp.footer.work"), href: "/arbeit-und-versicherung" },
        { label: t("lp.footer.parents"), href: "/eltern-info" },
      ],
    },
    {
      title: t("lp.footer.region"),
      links: [{ label: t("lp.footer.freiburg"), href: "/freiburg" }],
    },
  ];

  return (
    <DoodleCrewFooter
      wordmark="GREENMATCH"
      brand="GreenMatch"
      blurb={t("lp.footer.purpose")}
      tagline={t("lp.footer.tag")}
      columns={columns}
      actions={[]}
      copyright={`© ${new Date().getFullYear()} GreenMatch`}
      legal={[
        { label: t("lp.footer.terms"), href: "/nutzungsbedingungen" },
        { label: t("lp.footer.privacy"), href: "/datenschutz" },
      ]}
      socials={[]}
      backToTopLabel={t("lp.footer.top")}
      crew={crewFor(t)}
      crewLabel={t("lp.footer.crew")}
      navLabel={t("lp.footer.nav")}
      doodles={DOODLES}
      doodleCount={10}
      palette={PALETTE}
      fontFamily={DISPLAY_FONT}
      serifFamily={TEXT_FONT}
      height="680px"
    />
  );
}

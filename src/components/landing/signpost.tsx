import { Link } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";
import { startPage } from "@/lib/start-page";
import { useI18n } from "@/lib/i18n";

/** Wegweiser im Garten: zwei gleich große Schilder an einem Pfosten, eins für jede Seite des Marktplatzes. */
export function Signpost() {
  const { t } = useI18n();
  const { user } = useAuth();
  if (user) {
    return (
      <div className="signpost signpost-single">
        <Link to={startPage(user)} className="sign sign-right sign-teal">
          <span>{t("lp.hero.cta.dashboard")}</span>
        </Link>
      </div>
    );
  }
  return (
    <div className="signpost">
      <Link to="/auth" search={{ mode: "signup", role: "customer" }} className="sign sign-left sign-teal">
        <span>{t("lp.hero.cta.customer")}</span>
      </Link>
      <Link to="/auth" search={{ mode: "signup", role: "helper" }} className="sign sign-right sign-rose">
        <span>{t("lp.hero.cta.helper")}</span>
      </Link>
    </div>
  );
}

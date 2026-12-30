import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";

import appCss from "../styles.css?url";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { AuthProvider } from "@/lib/auth";
import { THEME_SCRIPT } from "@/lib/theme";
import { Toaster } from "@/components/ui/sonner";

/** Diese beiden Seiten ersetzen die ganze Oberfläche und brauchen deshalb ihren eigenen Sprach-Rahmen. */
function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("app.errorPage.notFound")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("app.errorPage.notFoundHint")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("app.errorPage.home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

const NotFoundComponent = () => (
  <I18nProvider>
    <NotFoundPage />
  </I18nProvider>
);

function ErrorPage({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useI18n();
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("app.errorPage.failed")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("app.errorPage.failedHint")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("app.errorPage.retry")}
          </button>
          <a
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("app.errorPage.home")}
          </a>
        </div>
      </div>
    </div>
  );
}

const ErrorComponent = (props: { error: unknown; reset: () => void }) => (
  <I18nProvider>
    <ErrorPage {...props} />
  </I18nProvider>
);

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "GreenMatch — Gartenhilfe aus der Nachbarschaft" },
      {
        name: "description",
        content:
          "Nachbarschaftliche Gartenhilfe: Gartenbesitzer finden Helfer von nebenan – Jugendliche mit Zustimmung der Eltern, Nachbarn und Profi-Gärtner.",
      },
      { property: "og:title", content: "GreenMatch — Gartenhilfe aus der Nachbarschaft" },
      { property: "og:description", content: "Fair. Lokal. Verifiziert." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const nonce = useRouter().options.ssr?.nonce;
  return (
    <html lang="de" suppressHydrationWarning>
      <head>
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <Outlet />
          <Toaster richColors position="bottom-right" />
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}

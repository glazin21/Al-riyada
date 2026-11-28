import { createFileRoute } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { ContentPage } from "@/components/site/ContentPage";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/privacy")({
  head: (ctx) => pageSeo(ctx, "privacy"),
  component: () => <ContentPage slug="privacy" showUpdated />,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

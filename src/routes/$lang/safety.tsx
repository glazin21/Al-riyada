import { createFileRoute } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { ContentPage } from "@/components/site/ContentPage";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/safety")({
  head: (ctx) => pageSeo(ctx, "safety"),
  component: () => <ContentPage slug="safety" showUpdated />,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

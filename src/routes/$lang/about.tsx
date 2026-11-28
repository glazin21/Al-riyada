import { createFileRoute } from "@tanstack/react-router";
import { pageSeo } from "@/lib/seo";
import { ContentPage } from "@/components/site/ContentPage";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";

export const Route = createFileRoute("/$lang/about")({
  head: (ctx) => pageSeo(ctx, "about"),
  component: () => <ContentPage slug="about" showUpdated />,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

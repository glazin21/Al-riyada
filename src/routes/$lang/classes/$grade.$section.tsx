import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { classGradeSectionQuery } from "@/lib/queries";
import { langOf, seo } from "@/lib/seo";
import { RouteError, RouteNotFound } from "@/components/site/RouteStates";
import { ClassHubView } from "@/components/site/ClassHubView";

export const Route = createFileRoute("/$lang/classes/$grade/$section")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(classGradeSectionQuery(params.grade, params.section)),
  head: ({ params, loaderData }) => {
    const ar = langOf(params.lang) === "ar";
    if (!loaderData || !loaderData.cls) {
      return seo(
        params.lang,
        ar ? "الشعبة غير موجودة" : "Class not found",
        ar ? "الشعبة غير موجودة" : "Class not found",
      );
    }
    const c = loaderData.cls;
    const name = ar ? c.name_ar : c.name_en || c.name_ar;
    return seo(
      params.lang,
      name,
      ar
        ? `مواد ${name} ومدرّسوها والجدول اليومي ومحادثة الصف.`
        : `Subjects, teachers, daily schedule and chat for ${name}.`,
    );
  },
  component: ClassByGradeSectionPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ClassByGradeSectionPage() {
  const { grade, section } = Route.useParams();
  const { data } = useSuspenseQuery(classGradeSectionQuery(grade, section));
  const queryClient = useQueryClient();

  return (
    <ClassHubView
      data={data}
      onRefresh={async () => {
        await queryClient.invalidateQueries({ queryKey: ["class-gs", grade, section] });
      }}
    />
  );
}

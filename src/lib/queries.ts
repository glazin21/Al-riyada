import { queryOptions } from "@tanstack/react-query";
import * as api from "./public.functions";

export const siteQuery = queryOptions({
  queryKey: ["site"],
  queryFn: () => api.getSite(),
  staleTime: 0,
});
export const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => api.getHome() });
export const pageQuery = (slug: string) =>
  queryOptions({ queryKey: ["page", slug], queryFn: () => api.getPage({ data: slug }) });
export const postsQuery = queryOptions({ queryKey: ["posts"], queryFn: () => api.listPosts() });
export const postQuery = (id: string) =>
  queryOptions({ queryKey: ["post", id], queryFn: () => api.getPost({ data: id }) });
export const eventsQuery = queryOptions({ queryKey: ["events"], queryFn: () => api.listEvents() });
export const examsQuery = queryOptions({ queryKey: ["exams"], queryFn: () => api.listExams() });
export const gradesQuery = queryOptions({ queryKey: ["grades"], queryFn: () => api.listGrades() });
export const gradeQuery = (slug: string) =>
  queryOptions({ queryKey: ["grade", slug], queryFn: () => api.getGrade({ data: slug }) });
export const classQuery = (slug: string) =>
  queryOptions({ queryKey: ["class", slug], queryFn: () => api.getClass({ data: slug }) });
export const classGradeSectionQuery = (grade: string, section: string) =>
  queryOptions({
    queryKey: ["class-gs", grade, section],
    queryFn: () => api.getClassByGradeSection({ data: { grade, section } }),
  });
export const subjectQuery = (id: string) =>
  queryOptions({ queryKey: ["subject", id], queryFn: () => api.getSubject({ data: id }) });
export const honorQuery = queryOptions({ queryKey: ["honor"], queryFn: () => api.listHonor() });
export const galleryQuery = queryOptions({
  queryKey: ["gallery"],
  queryFn: () => api.listGallery(),
});
export const staffQuery = queryOptions({ queryKey: ["staff"], queryFn: () => api.listStaff() });

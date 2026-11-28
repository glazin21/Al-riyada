import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Signature button: solid navy pill with a small solid gold arrow circle; turns gold on hover. */
export const pillClass =
  "group inline-flex items-center gap-3 rounded-full bg-navy py-2 ps-6 pe-2 text-sm font-semibold text-primary-foreground transition-colors duration-200 hover:bg-gold hover:text-gold-foreground focus-visible:outline-offset-4";

export function PillArrow() {
  return (
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-gold text-gold-foreground transition-colors group-hover:bg-navy group-hover:text-primary-foreground">
      <ArrowRight className="h-4 w-4 flip-rtl" aria-hidden />
    </span>
  );
}

export function SectionTitle({
  children,
  center,
  className,
  as: Tag = "h2",
  ...rest
}: {
  children: ReactNode;
  center?: boolean;
  className?: string;
  as?: "h1" | "h2" | "h3";
  [key: string]: unknown;
}) {
  return (
    <Tag
      {...rest}
      className={cn(
        "text-2xl md:text-3xl",
        center ? "gold-underline-center text-center" : "gold-underline",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function PageHeader({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children?: ReactNode;
}) {
  return (
    <section className="border-b bg-off-white">
      <div className="container-page py-10 md:py-14">
        {children}
        <h1 className="gold-underline text-3xl md:text-4xl">{title}</h1>
        {intro && <p className="mt-4 max-w-2xl text-base md:text-lg">{intro}</p>}
      </div>
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed bg-off-white px-6 py-10 text-center">
      {children}
    </p>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border bg-card shadow-soft", className)}>{children}</div>;
}

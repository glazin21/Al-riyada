import { useRouter } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { useI18n } from "@/lib/i18n/context";
import { isInternalPath } from "@/lib/site";
import { applyNavDirection } from "@/lib/tab-direction";

/**
 * Link for admin-editable destinations (menu items, hero button). Internal paths like "/about"
 * get the current language prefix and use client navigation; anything else opens as an external link.
 */
export function SiteLink({
  to,
  onClick,
  ...rest
}: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const router = useRouter();
  const { lang } = useI18n();
  const normalizedTo = to === "/forums" ? "/forum" : to;
  if (!isInternalPath(normalizedTo)) {
    return (
      <a
        href={normalizedTo}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onClick}
        {...rest}
      />
    );
  }
  const href = `/${lang}${normalizedTo === "/" ? "" : normalizedTo}`;
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    applyNavDirection(window.location.pathname, href);
    void router.navigate({ href });
  };
  return <a href={href} onClick={handle} {...rest} />;
}

import { Outlet } from "react-router-dom";
import { SiteFooter, SiteHeader } from "./SiteHeader";
import { ScrollToTop } from "./ScrollToTop";

export function Layout() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <ScrollToTop />
      <SiteHeader />
      <div className="h-16" aria-hidden />
      <main className="flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
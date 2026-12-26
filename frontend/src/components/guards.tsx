import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useMe } from "@/lib/session";
import { PageLoader } from "@/components/common/PageLoader";

export function RequireUser({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <PageLoader label="Checking your session…" />;
  if (!me) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (me.role === "admin" || me.role === "librarian") {
    return <Navigate to="/librarian" replace />;
  }
  return <>{children}</>;
}

export function RequireLibrarian({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <PageLoader label="Verifying librarian access…" />;
  if (!me) {
    return <Navigate to={`/login?as=librarian&next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (me.role !== "admin" && me.role !== "librarian") {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { data: me, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <PageLoader label="Verifying administrator access…" />;
  if (!me) {
    return <Navigate to={`/login?as=librarian&next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (me.role !== "admin") {
    return <Navigate to={me.role === "librarian" ? "/librarian" : "/dashboard"} replace />;
  }
  return <>{children}</>;
}
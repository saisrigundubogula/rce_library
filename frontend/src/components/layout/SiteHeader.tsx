import { BRAND } from "@/lib/brand";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, LogOut, Menu, MessagesSquare, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isLibrarianRole, useMe, endSession } from "@/lib/session";

// First name, unless it's just an initial ("K. Ramesh" → "K. Ramesh", "Ananya Sharma" → "Ananya").
function displayName(fullName: string): string {
  const first = fullName.split(" ")[0];
  return first.replace(".", "").length <= 2 ? fullName : first;
}

const NAV_LINKS = [
  { to: "/home", label: "Home", testid: "nav-home-link" },
  { to: "/discover", label: "Discover Books", testid: "nav-discover-link" },
  { to: "/categories", label: "Categories", testid: "nav-categories-link" },
  { to: "/about", label: "About", testid: "nav-about-link" },
  { to: "/feedback", label: "Feedback", testid: "nav-feedback-link" },
];

export function SiteHeader() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  const openAssistant = () => {
    window.dispatchEvent(new CustomEvent("rce-open-assistant"));
    setMobileOpen(false);
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-primary/15 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3" data-testid="header-brand-link">
          <span className="block h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-[#FBF5EC] shadow-sm">
            <img
              src={BRAND.logo}
              alt="Ramachandra College of Engineering logo"
              className="h-full w-full scale-[1.32] object-cover"
              data-testid="header-college-logo"
            />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate font-heading text-[15px] font-bold tracking-wide text-foreground">
              RCE DIGITAL LIBRARY
            </span>
            <span className="block truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
              Ramachandra College of Engineering
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              data-testid={link.testid}
              className={({ isActive }) =>
                `rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? "text-primary" : "text-foreground/80 hover:text-foreground"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
          <button
            type="button"
            onClick={openAssistant}
            data-testid="nav-assistant-button"
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-foreground/80 transition-colors hover:text-primary/80"
          >
            <MessagesSquare className="h-4 w-4" aria-hidden />
            AI Assistant
          </button>
        </nav>

        <div className="flex items-center gap-2">
          {me ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button variant="outline" size="sm" className="gap-2" data-testid="header-account-button">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 font-mono text-[10px] font-bold text-primary">
                      {me.full_name.slice(0, 1)}
                    </span>
                    <span className="hidden max-w-28 truncate sm:inline">{displayName(me.full_name)}</span>
                  </Button>
                }
              />
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <span className="block text-sm font-semibold">{me.full_name}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{me.student_id}</span>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  data-testid="header-my-library-item"
                  onClick={() => navigate(isLibrarianRole(me.role) ? "/librarian" : "/dashboard")}
                >
                  <LayoutDashboard className="h-4 w-4" aria-hidden />
                  {isLibrarianRole(me.role) ? "Librarian Console" : "My Library"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={openAssistant} data-testid="header-assistant-item">
                  <MessagesSquare className="h-4 w-4" aria-hidden />
                  AI Assistant
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  data-testid="header-logout-item"
                  onClick={() => void endSession("/")}
                >
                  <LogOut className="h-4 w-4" aria-hidden />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                render={<Link to="/login?as=librarian" />}
                className="hidden font-semibold text-foreground/80 hover:text-primary sm:inline-flex"
                data-testid="nav-librarian-login-button"
              >
                Librarian
              </Button>
              {location.pathname !== "/login" && (
                <Button
                  size="sm"
                  render={<Link to="/login" />}
                  className="font-semibold"
                  data-testid="nav-login-button"
                >
                  Student Login
                </Button>
              )}
            </div>
          )}

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button variant="ghost" size="icon" className="lg:hidden" data-testid="mobile-menu-button" aria-label="Open menu">
                  <Menu className="h-5 w-5" />
                </Button>
              }
            />
            <SheetContent side="right" className="w-72 border-border bg-background">
              <SheetTitle className="font-heading text-foreground">RCE Digital Library</SheetTitle>
              <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile">
                {NAV_LINKS.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.to === "/"}
                    data-testid={`mobile-${link.testid}`}
                    className={({ isActive }) =>
                      `rounded-md px-3 py-2.5 text-sm font-medium ${
                        isActive ? "bg-primary/10 text-primary" : "text-foreground/80"
                      }`
                    }
                  >
                    {link.label}
                  </NavLink>
                ))}
                <button
                  type="button"
                  onClick={openAssistant}
                  data-testid="mobile-nav-assistant-button"
                  className="rounded-md px-3 py-2.5 text-left text-sm font-medium text-foreground/80"
                >
                  AI Assistant
                </button>
                {me ? (
                  <NavLink
                    to={isLibrarianRole(me.role) ? "/librarian" : "/dashboard"}
                    data-testid="mobile-nav-portal-link"
                    className="rounded-md px-3 py-2.5 text-sm font-medium text-foreground/80"
                  >
                    {isLibrarianRole(me.role) ? "Librarian Console" : "My Library"}
                  </NavLink>
                ) : (
                  <>
                    <NavLink
                      to="/login"
                      data-testid="mobile-nav-login-link"
                      className="mt-2 rounded-md bg-primary px-3 py-2.5 text-center text-sm font-bold text-primary-foreground"
                    >
                      Student Login
                    </NavLink>
                    <NavLink
                      to="/login?as=librarian"
                      data-testid="mobile-nav-librarian-login-link"
                      className="mt-1 rounded-md border border-border px-3 py-2.5 text-center text-sm font-semibold text-foreground/80"
                    >
                      Librarian Login
                    </NavLink>
                  </>
                )}
              </nav>
              <p className="mt-8 text-xs text-muted-foreground">Discover Knowledge. Explore Possibilities.</p>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative z-10 border-t border-border bg-secondary">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="flex items-center gap-3">
            <span className="block h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-[#FBF5EC]">
              <img
                src={BRAND.logo}
                alt="Ramachandra College of Engineering logo"
                className="h-full w-full scale-110 object-cover"
                data-testid="footer-college-logo"
              />
            </span>
            <div>
              <p className="font-heading text-lg font-bold text-foreground">RCE Digital Library</p>
              <p className="text-xs uppercase tracking-[0.16em] text-primary">
                Discover Knowledge. Explore Possibilities.
              </p>
            </div>
          </div>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            The central library of Ramachandra College of Engineering, Eluru — an extensive academic
            collection, a smart digital catalogue and an AI knowledge assistant, open to every
            department of engineering.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Explore</p>
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
            <li><Link to="/discover" className="hover:text-primary/80" data-testid="footer-discover-link">Discover Books</Link></li>
            <li><Link to="/categories" className="hover:text-primary/80" data-testid="footer-categories-link">Categories</Link></li>
            <li><Link to="/feedback" className="hover:text-primary/80" data-testid="footer-feedback-link">Share Feedback</Link></li>
            <li><Link to="/login" className="hover:text-primary/80" data-testid="footer-login-link">Student Portal</Link></li>
            <li><Link to="/login?as=librarian" className="hover:text-primary/80" data-testid="footer-librarian-login-link">Librarian Login</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Visit the Library</p>
          <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
            <li>Ramachandra College of Engineering</li>
            <li>Eluru, Andhra Pradesh 534007, India</li>
            <li className="font-mono text-xs">Mon–Fri 8:00–18:00 · Sat 9:00–14:00</li>
            <li className="font-mono text-xs">library@rce.edu.in</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border py-4 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Ramachandra College of Engineering · RCE Digital Library
      </div>
    </footer>
  );
}

export function QuickSearchLink() {
  return (
    <Link
      to="/discover"
      data-testid="header-quick-search-link"
      className="hidden items-center gap-2 rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary/80 md:inline-flex"
      aria-label="Search library catalogue"
    >
      <Search className="h-3.5 w-3.5" aria-hidden />
      Search catalogue
    </Link>
  );
}
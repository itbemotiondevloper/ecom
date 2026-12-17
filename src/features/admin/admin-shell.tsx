"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, Check, ChevronDown, ChevronRight, Command, ExternalLink, Monitor, Moon, PanelLeftClose, PanelLeftOpen,
  Search, Settings, Sun, UserRound, X,
} from "lucide-react";
import { apiFetch } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, MenuItem, MenuSeparator } from "@/components/ui/overlay";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import { breadcrumbsForPath, groupStorageKey, sidebarStorageKey, visibleGroups } from "@/features/admin/navigation";
import { CommandPalette } from "@/features/admin/command-palette";

export interface AdminShellUser { uid: string; email: string; displayName: string; permissions: string[] }
export interface ShellNotification { id: string; action: string; resourceType: string; actorId: string; timestamp: string }

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function readableAction(action: string) {
  return action.replaceAll(".", " · ").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function ThemeMenu() {
  const { mode, setMode, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mounted gate avoids theme icon hydration mismatch
    setMounted(true);
  }, []);
  const options: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  // Render a neutral placeholder until client has read localStorage,
  // preventing server/client icon mismatch (Moon vs Sun hydration error).
  const CurrentIcon = !mounted ? Monitor : resolvedTheme === "dark" ? Moon : Sun;
  return (
    <DropdownMenu align="end" trigger={<span className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Change theme"><CurrentIcon className="size-4" /></span>}>
      {(close) => (
        <>
          {options.map(({ value, label, icon: Icon }) => (
            <MenuItem key={value} onSelect={() => { setMode(value); close(); }}>
              <Icon className="size-4" />
              <span className="flex-1">{label}</span>
              {mode === value && <Check className="size-3.5 text-brand" />}
            </MenuItem>
          ))}
        </>
      )}
    </DropdownMenu>
  );
}

function NotificationMenu({ notifications }: { notifications: ShellNotification[] }) {
  const router = useRouter();
  return (
    <DropdownMenu
      align="end"
      className="w-80"
      trigger={
        <span className="relative grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-ink" aria-label="Notifications">
          <Bell className="size-4" />
          {notifications.length > 0 && <span className="absolute right-2 top-2 size-1.5 rounded-full bg-brand ring-2 ring-surface" />}
        </span>
      }
      >
      {(close) => (
        <div>
          <div className="flex items-center justify-between px-2.5 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Recent activity</p>
            <span className="text-[11px] text-muted">{notifications.length}</span>
          </div>
          <MenuSeparator />
          {notifications.length === 0 ? <p className="px-2.5 py-6 text-center text-xs text-muted">No administrative activity yet.</p> : (
            <div className="max-h-72 overflow-y-auto">
              {notifications.map((item) => (
                <div key={item.id} className="flex gap-2.5 rounded-md px-2.5 py-2 hover:bg-surface-2">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-brand/70" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-ink">{readableAction(item.action)}</p>
                    <p className="truncate text-[11px] text-muted">{item.resourceType} · {relativeTime(item.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          <MenuSeparator />
          <MenuItem onSelect={() => { close(); router.push("/admin/audit-logs"); }}><ExternalLink className="size-4" /> View audit log</MenuItem>
        </div>
      )}
    </DropdownMenu>
  );
}

function ProfileMenu({ admin, onSignOut }: { admin: AdminShellUser; onSignOut: () => void }) {
  const canSettings = admin.permissions.includes("settings.view");
  return (
    <DropdownMenu
      align="end"
      className="w-60"
      trigger={
        <span className="flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-surface-2">
          <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink">{admin.displayName.slice(0, 1).toUpperCase()}</span>
          <span className="hidden text-left sm:block"><span className="block max-w-32 truncate text-xs font-semibold text-ink">{admin.displayName}</span><span className="block max-w-32 truncate text-[11px] text-muted">{admin.email}</span></span>
          <ChevronDown className="hidden size-3.5 text-muted sm:block" />
        </span>
      }
    >
      {(close) => (
        <>
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold text-ink">{admin.displayName}</p>
            <p className="truncate text-xs text-muted">{admin.email}</p>
          </div>
          <MenuSeparator />
          <Link href="/admin/profile" onClick={close}><MenuItem><UserRound className="size-4" /> My profile</MenuItem></Link>
          {canSettings && <Link href="/admin/settings" onClick={close}><MenuItem><Settings className="size-4" /> Settings</MenuItem></Link>}
          <MenuSeparator />
          <MenuItem variant="danger" onSelect={() => { close(); onSignOut(); }}><X className="size-4" /> Sign out</MenuItem>
        </>
      )}
    </DropdownMenu>
  );
}

export function AdminShell({ admin, notifications, children }: { admin: AdminShellUser; notifications: ShellNotification[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");

  const groups = useMemo(() => visibleGroups(admin.permissions), [admin.permissions]);

  useEffect(() => {
    try {
      // Sidebar preferences live in localStorage and are restored after mount.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(window.localStorage.getItem(sidebarStorageKey) === "true");
      const stored = window.localStorage.getItem(groupStorageKey);
      if (stored) setOpenGroups(JSON.parse(stored) as Record<string, boolean>);
      else setOpenGroups(Object.fromEntries(groups.map((group) => [group.id, group.defaultOpen ?? true])));
    } catch { /* preferences are best effort */ }
  }, [groups]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setPaletteOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem(sidebarStorageKey, String(next));
      return next;
    });
  }, []);

  const toggleGroup = useCallback((id: string) => {
    setOpenGroups((current) => {
      const next = { ...current, [id]: !(current[id] ?? true) };
      window.localStorage.setItem(groupStorageKey, JSON.stringify(next));
      return next;
    });
  }, []);

  const signOut = useCallback(async () => {
    setError("");
    try { await apiFetch("/api/v1/auth/session", { method: "DELETE" }); router.replace("/admin/login"); router.refresh(); }
    catch { setError("Sign out failed. Try again."); }
  }, [router]);

  const crumbs = breadcrumbsForPath(pathname);

  const navContent = (mobile: boolean) => (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-14 shrink-0 items-center border-b border-line", collapsed && !mobile ? "justify-center px-2" : "gap-2.5 px-4")}>
        <Link href="/admin" className="flex items-center gap-2.5 overflow-hidden">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-sm font-bold text-white">B</span>
          {(!collapsed || mobile) && <span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">BeMotion</span><span className="block truncate text-[10px] uppercase tracking-[0.14em] text-muted">Commerce</span></span>}
        </Link>
        {!collapsed && !mobile && <button type="button" onClick={toggleCollapsed} aria-label="Collapse sidebar" className="ml-auto grid size-7 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"><PanelLeftClose className="size-4" /></button>}
        {mobile && <button type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" className="ml-auto grid size-8 place-items-center rounded-md text-muted hover:bg-surface-2"><X className="size-4" /></button>}
      </div>

      <nav aria-label="Administration" className="flex-1 overflow-y-auto px-2 py-3">
        {groups.map((group) => {
          const open = openGroups[group.id] ?? group.defaultOpen ?? true;
          return (
            <div key={group.id} className="mb-1.5">
              {(!collapsed || mobile) && (
                <button type="button" onClick={() => toggleGroup(group.id)} aria-expanded={open} className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted/80 hover:text-ink">
                  <ChevronRight className={cn("size-3 transition-transform", open && "rotate-90")} />
                  {group.label}
                </button>
              )}
              {collapsed && !mobile && <div className="mx-2 my-2 h-px bg-line" />}
              {(open || (collapsed && !mobile)) && (
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = isActive(pathname, item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed && !mobile ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center rounded-lg text-sm transition-colors",
                          collapsed && !mobile ? "justify-center px-0 py-2" : "gap-2.5 px-2 py-1.5",
                          active ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-soft hover:bg-surface-2 hover:text-ink",
                        )}
                      >
                        {active && <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-brand" aria-hidden />}
                        <Icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-muted group-hover:text-ink")} />
                        {(!collapsed || mobile) && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className={cn("border-t border-line p-2", collapsed && !mobile && "flex flex-col items-center gap-1")}>
        <button type="button" onClick={() => setPaletteOpen(true)} className={cn("flex w-full items-center rounded-lg text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink", collapsed && !mobile ? "justify-center p-2" : "gap-2 px-2 py-1.5")} title="Open command palette">
          <Command className="size-4" />
          {(!collapsed || mobile) && <><span className="flex-1 text-left">Command</span><kbd className="rounded border border-line bg-surface px-1 text-[10px]">⌘K</kbd></>}
        </button>
        {(!collapsed || mobile) && <button type="button" onClick={signOut} className="mt-0.5 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-muted transition-colors hover:bg-danger-soft hover:text-danger"><X className="size-4" /> Sign out</button>}
        {error && (!collapsed || mobile) && <p role="alert" className="px-2 py-1 text-[11px] text-danger">{error}</p>}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-app">
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden border-r border-line bg-surface transition-[width] duration-200 lg:block", collapsed ? "w-[68px]" : "w-[248px]")}>{navContent(false)}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-[60] flex lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/50" aria-label="Close navigation backdrop" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-[272px] flex-col border-r border-line bg-surface shadow-pop">{navContent(true)}</aside>
        </div>
      )}

      <div className={cn("flex min-h-screen flex-col transition-[padding] duration-200", collapsed ? "lg:pl-[68px]" : "lg:pl-[248px]")}>
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-5">
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><PanelLeftOpen /></Button>
            <Button variant="ghost" size="icon" className="hidden lg:inline-flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={toggleCollapsed}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>

            <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-xs text-muted md:flex">
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 && <ChevronRight className="size-3 shrink-0 text-muted/60" />}
                  {crumb.href && index < crumbs.length - 1 ? <Link href={crumb.href} className="truncate hover:text-ink">{crumb.label}</Link> : <span className={cn("truncate", index === crumbs.length - 1 && "font-medium text-ink-soft")}>{crumb.label}</span>}
                </span>
              ))}
            </nav>

            <button type="button" onClick={() => setPaletteOpen(true)} className="ml-auto flex h-9 max-w-[220px] flex-1 items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-muted transition-colors hover:border-line-strong hover:text-ink md:ml-auto md:max-w-xs">
              <Search className="size-3.5" /><span className="flex-1 text-left">Search admin…</span><kbd className="hidden rounded border border-line bg-surface px-1 text-[10px] sm:inline">⌘K</kbd>
            </button>

            <div className="flex items-center gap-0.5">
              <NotificationMenu notifications={notifications} />
              <ThemeMenu />
              <ProfileMenu admin={admin} onSignOut={() => void signOut()} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        <footer className="mx-auto w-full max-w-[1480px] px-4 pb-6 text-[11px] text-muted sm:px-6 lg:px-8">BeMotion Commerce · Internal administration</footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} admin={admin} onSignOut={() => void signOut()} />
    </div>
  );
}

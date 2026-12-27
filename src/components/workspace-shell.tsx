"use client";

import {
  Activity,
  ArrowRight,
  ChevronDown,
  CircleHelp,
  Compass,
  Cpu,
  FilePlus2,
  FolderKanban,
  LibraryBig,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareText,
  MoreHorizontal,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Puzzle,
  Search,
  Settings2,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { filterCommands, NAV_ITEMS, WORKSPACE_COMMANDS } from "@/lib/navigation";
import type { NavItem, WorkspaceCommand } from "@/lib/navigation";
import { useWorkspaceTheme } from "@/components/workspace-provider";
import { authClient } from "@/lib/auth-client";

const ICONS: Record<NavItem["icon"], LucideIcon> = {
  home: MessageSquareText,
  projects: FolderKanban,
  library: LibraryBig,
  explore: Compass,
  plugins: Puzzle,
  tools: Plug,
  providers: Cpu,
  tasks: ListChecks,
  settings: Settings2,
};

const MAIN_NAV_ITEMS = NAV_ITEMS.filter((item) =>
  ["/projects", "/library", "/explore", "/plugins"].includes(item.href),
);
const WORKSPACE_TOOL_ITEMS = NAV_ITEMS.filter((item) =>
  ["/tools", "/providers", "/agent-tasks"].includes(item.href),
);

function NavigationLink({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      className={`nav-link${active ? " is-active" : ""}`}
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      aria-current={active ? "page" : undefined}
    >
      <Icon aria-hidden="true" size={16} strokeWidth={1.8} />
      <span className="nav-label">{item.label}</span>
      {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
      {active && !collapsed ? <span className="nav-active-mark" aria-hidden="true" /> : null}
    </Link>
  );
}

function commandIcon(command: WorkspaceCommand): LucideIcon {
  if (command.id === "new-chat") return FilePlus2;
  if (command.action === "toggle-sidebar") return PanelLeftClose;
  if (command.theme === "dark") return Moon;
  if (command.theme === "light") return Sun;
  if (command.theme === "system") return Activity;
  const page = NAV_ITEMS.find((item) => item.href === command.href);
  return page ? ICONS[page.icon] : Search;
}

export function WorkspaceShell({
  children,
  user,
  previewMode = false,
  ownerMode = false,
}: {
  children: ReactNode;
  user: { name: string; email: string };
  previewMode?: boolean;
  ownerMode?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { setThemePreference } = useWorkspaceTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [activeCommandIndex, setActiveCommandIndex] = useState(0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const commandInputRef = useRef<HTMLInputElement>(null);

  const commandResults = useMemo(
    () => filterCommands(WORKSPACE_COMMANDS, commandQuery),
    [commandQuery],
  );

  const openCommandPalette = useCallback(() => {
    setCommandQuery("");
    setActiveCommandIndex(0);
    setPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setPaletteOpen(false);
    setCommandQuery("");
    setActiveCommandIndex(0);
  }, []);

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) closeCommandPalette();
        else openCommandPalette();
      }
      if (event.key === "Escape") {
        closeCommandPalette();
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [closeCommandPalette, openCommandPalette, paletteOpen]);

  useEffect(() => {
    if (paletteOpen) {
      window.requestAnimationFrame(() => commandInputRef.current?.focus());
    }
  }, [paletteOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  function toggleSidebar() {
    setCollapsed((current) => !current);
  }

  function openMobileNavigation() {
    setCollapsed(false);
    setMobileOpen(true);
  }

  function startNewChat() {
    window.dispatchEvent(new Event("artex:new-chat"));
    if (pathname !== "/") router.push("/");
    setMobileOpen(false);
  }

  async function signOut() {
    if (isSigningOut) return;
    setIsSigningOut(true);
    setSignOutError(false);

    try {
      if (ownerMode) {
        const response = await fetch("/api/owner/access", { method: "DELETE" });
        if (!response.ok) {
          setSignOutError(true);
          return;
        }
        router.replace("/owner-access");
      } else {
        const result = await authClient.signOut();
        if (result.error) {
          setSignOutError(true);
          return;
        }
        router.replace("/sign-in");
      }
      router.refresh();
    } catch {
      setSignOutError(true);
    } finally {
      setIsSigningOut(false);
    }
  }

  function runCommand(command: WorkspaceCommand) {
    if (command.action === "toggle-sidebar") toggleSidebar();
    if (command.theme) setThemePreference(command.theme);
    if (command.href === "/") startNewChat();
    else if (command.href) router.push(command.href);
    closeCommandPalette();
  }

  function handleCommandKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveCommandIndex((current) =>
        commandResults.length ? (current + 1) % commandResults.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveCommandIndex((current) =>
        commandResults.length ? (current - 1 + commandResults.length) % commandResults.length : 0,
      );
    } else if (event.key === "Enter" && commandResults[activeCommandIndex]) {
      event.preventDefault();
      runCommand(commandResults[activeCommandIndex]);
    }
  }

  function handleCommandDialogKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab") return;
    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className={`app-frame${collapsed ? " sidebar-collapsed" : ""}`}>
      {mobileOpen ? (
        <button
          className="mobile-scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside className={`sidebar${collapsed ? " is-collapsed" : ""}${mobileOpen ? " mobile-open" : ""}`}>
        <div className="sidebar-brand-row">
          <Link className="brand-lockup" href="/" onClick={() => setMobileOpen(false)} aria-label="Artex home">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 28 28" fill="none">
                <path d="M14 3.5 24 21H4L14 3.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="m14 11.2 5.5 9.6h-11L14 11.2Z" fill="currentColor" fillOpacity=".82" />
              </svg>
            </span>
            <span className="brand-copy">
              <span className="brand-name">artex</span>
            </span>
          </Link>
          <button
            className="icon-button sidebar-collapse-button"
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={toggleSidebar}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button
            className="icon-button sidebar-mobile-close"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <div className="sidebar-actions">
          <button className="new-chat-button" type="button" onClick={startNewChat} title={collapsed ? "New chat" : undefined} aria-label="New chat">
            <Plus size={17} strokeWidth={1.8} aria-hidden="true" />
            <span className="nav-label">New</span>
          </button>
          <button
            className="nav-link search-nav-button"
            type="button"
            onClick={openCommandPalette}
            title={collapsed ? "Search and commands" : undefined}
            aria-label="Search and commands"
          >
            <Search size={16} strokeWidth={1.8} aria-hidden="true" />
            <span className="nav-label">Search</span>
            {!collapsed ? <span className="nav-shortcut">⌘ K</span> : null}
          </button>
        </div>

        <div className="sidebar-scroll-area">
          <nav className="nav-list" aria-label="Main navigation">
            {MAIN_NAV_ITEMS.map((item) => (
              <NavigationLink
                key={item.href}
                item={item}
                active={pathname === item.href}
                collapsed={collapsed}
                onNavigate={() => setMobileOpen(false)}
              />
            ))}
          </nav>

          <details className="sidebar-disclosure sidebar-collection" open>
            <summary className="sidebar-disclosure-heading">
              <span className="sidebar-disclosure-title">Pinned</span>
              <ChevronDown className="disclosure-chevron" size={13} />
            </summary>
            <p className="sidebar-empty-note">No pinned projects yet.</p>
          </details>

          <details className="sidebar-disclosure sidebar-collection" open>
            <summary className="sidebar-disclosure-heading">
              <span className="sidebar-disclosure-title">Recents</span>
              <ChevronDown className="disclosure-chevron" size={13} />
            </summary>
            <p className="sidebar-empty-note">Your conversations will appear here.</p>
          </details>

          <details className="sidebar-disclosure">
            <summary className="sidebar-disclosure-heading">
              <span className="sidebar-disclosure-title"><MoreHorizontal size={15} />Workspace tools</span>
              <ChevronDown className="disclosure-chevron" size={13} />
            </summary>
            <div className="sidebar-disclosure-body">
              {WORKSPACE_TOOL_ITEMS.map((item) => (
                <NavigationLink
                  key={item.href}
                  item={item}
                  active={pathname === item.href}
                  collapsed={collapsed}
                  onNavigate={() => setMobileOpen(false)}
                />
              ))}
            </div>
          </details>

        </div>

        <div className="sidebar-footer">
          <div className="workspace-profile">
            <span className="profile-avatar" aria-hidden="true">
              {user.name.trim().charAt(0).toUpperCase() || "A"}
            </span>
            <span className="profile-copy" title={user.email}>
              <span>{user.name}</span>
              <span>{user.email}</span>
            </span>
            <Link className="profile-settings" href="/settings" aria-label="Workspace settings" title="Workspace settings">
              <Settings2 size={16} />
            </Link>
          </div>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button
            className="icon-button mobile-menu-button"
            type="button"
            aria-label="Open navigation"
            onClick={openMobileNavigation}
          >
            <Menu size={18} />
          </button>
          <div className="topbar-status"><span className="status-dot" />{previewMode ? "Local preview · sign-in skipped" : ownerMode ? "Owner workspace" : "Private workspace"}</div>
          <div className="topbar-trailing">
            {!previewMode ? (
              <>
                {signOutError ? <span className="topbar-auth-error" role="status">Sign out failed; retry.</span> : null}
                <button
                  className="icon-button topbar-signout"
                  type="button"
                  onClick={signOut}
                  aria-label={isSigningOut ? "Signing out" : "Sign out"}
                  title={isSigningOut ? "Signing out…" : "Sign out"}
                  disabled={isSigningOut}
                >
                  <LogOut size={15} strokeWidth={1.8} />
                </button>
              </>
            ) : null}
            {ownerMode ? (
              <Link className="icon-button topbar-owner" href="/owner" aria-label="Owner dashboard" title="Owner dashboard">
                <Settings2 size={16} strokeWidth={1.8} />
              </Link>
            ) : null}
            <button className="icon-button topbar-help" type="button" onClick={openCommandPalette} aria-label="Help and commands" title="Help and commands">
              <CircleHelp size={16} strokeWidth={1.8} />
            </button>
          </div>
        </header>

        <main className="workspace-main">{children}</main>
      </div>

      {paletteOpen ? (
        <div
          className="command-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCommandPalette();
          }}
        >
          <section
            className="command-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search commands"
            onKeyDown={handleCommandDialogKeyDown}
          >
            <div className="command-search-row">
              <Search size={19} strokeWidth={1.8} aria-hidden="true" />
              <input
                ref={commandInputRef}
                value={commandQuery}
                onChange={(event) => {
                  setCommandQuery(event.target.value);
                  setActiveCommandIndex(0);
                }}
                onKeyDown={handleCommandKeyDown}
                placeholder="Search pages, actions, and settings…"
                aria-label="Search pages and commands"
                aria-controls="command-results"
                aria-activedescendant={commandResults[activeCommandIndex] ? `command-${commandResults[activeCommandIndex].id}` : undefined}
              />
              <kbd>ESC</kbd>
            </div>
            <div className="command-list" id="command-results" role="listbox" aria-label="Commands">
              {commandResults.length ? (
                commandResults.map((command, index) => {
                  const Icon = commandIcon(command);
                  return (
                    <button
                      className={`command-result${index === activeCommandIndex ? " is-selected" : ""}`}
                      id={`command-${command.id}`}
                      type="button"
                      role="option"
                      aria-selected={index === activeCommandIndex}
                      key={command.id}
                      onMouseEnter={() => setActiveCommandIndex(index)}
                      onClick={() => runCommand(command)}
                    >
                      <span className="command-result-icon"><Icon size={16} strokeWidth={1.8} /></span>
                      <span className="command-result-copy">
                        <span>{command.label}</span>
                        <span>{command.description}</span>
                      </span>
                      {command.href ? <ArrowRight className="command-result-arrow" size={15} /> : null}
                    </button>
                  );
                })
              ) : (
                <div className="command-empty">
                  <Search size={18} />
                  <span>No matching commands</span>
                  <small>Try a page name or “theme”.</small>
                </div>
              )}
            </div>
            <div className="command-footer">
              <span><kbd>↑</kbd><kbd>↓</kbd> to navigate</span>
              <span><kbd>↵</kbd> to select</span>
              <span className="command-footer-brand"><Sparkles size={12} /> Artex commands</span>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

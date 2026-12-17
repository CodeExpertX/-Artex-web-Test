export type ThemePreference = "dark" | "light" | "system";

export type NavItem = {
  label: string;
  href: string;
  icon: "home" | "projects" | "library" | "explore" | "plugins" | "tools" | "providers" | "tasks" | "settings";
  description: string;
  badge?: string;
};

export const NAV_ITEMS: NavItem[] = [
  {
    label: "New chat",
    href: "/",
    icon: "home",
    description: "Start a new conversation",
  },
  {
    label: "Projects",
    href: "/projects",
    icon: "projects",
    description: "Organize work into projects",
  },
  {
    label: "Your library",
    href: "/library",
    icon: "library",
    description: "Find files and generated artifacts",
  },
  {
    label: "Explore",
    href: "/explore",
    icon: "explore",
    description: "Explore the Artex workspace",
    badge: "Beta",
  },
  {
    label: "Plugins",
    href: "/plugins",
    icon: "plugins",
    description: "Extend the workspace with plugins",
  },
  {
    label: "Tools & integrations",
    href: "/tools",
    icon: "tools",
    description: "Connect authorized tools",
  },
  {
    label: "AI providers",
    href: "/providers",
    icon: "providers",
    description: "Configure AI providers and models",
  },
  {
    label: "Agent tasks",
    href: "/agent-tasks",
    icon: "tasks",
    description: "Review autonomous agent work",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: "settings",
    description: "Workspace appearance and preferences",
  },
];

export type WorkspaceCommand = {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  href?: string;
  theme?: ThemePreference;
  action?: "toggle-sidebar";
};

export const WORKSPACE_COMMANDS: WorkspaceCommand[] = [
  {
    id: "new-chat",
    label: "Start a new chat",
    description: "Open a fresh conversation draft",
    keywords: ["conversation", "compose", "home"],
    href: "/",
  },
  ...NAV_ITEMS.filter((item) => item.href !== "/").map((item) => ({
    id: `go-${item.href.slice(1)}`,
    label: `Go to ${item.label}`,
    description: item.description,
    keywords: [item.label.toLowerCase(), item.href.slice(1), "navigate"],
    href: item.href,
  })),
  {
    id: "theme-dark",
    label: "Use dark appearance",
    description: "Set the workspace to its default dark theme",
    keywords: ["theme", "appearance", "dark mode"],
    theme: "dark",
  },
  {
    id: "theme-light",
    label: "Use light appearance",
    description: "Switch the workspace to a light theme",
    keywords: ["theme", "appearance", "light mode"],
    theme: "light",
  },
  {
    id: "theme-system",
    label: "Use system appearance",
    description: "Follow your operating system preference",
    keywords: ["theme", "appearance", "automatic", "system"],
    theme: "system",
  },
  {
    id: "toggle-sidebar",
    label: "Toggle sidebar",
    description: "Collapse or expand the workspace navigation",
    keywords: ["navigation", "sidebar", "collapse"],
    action: "toggle-sidebar",
  },
];

export type SectionContent = {
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  status: string;
  detail: string;
  icon: NavItem["icon"];
};

export const SECTION_CONTENT: Record<string, SectionContent> = {
  projects: {
    slug: "projects",
    title: "Projects",
    eyebrow: "Your work, in context",
    description: "A focused home for repositories, conversations, instructions, and project history.",
    status: "Planned",
    detail: "Project creation and durable project storage are not connected in this foundation build. Nothing has been created or saved here.",
    icon: "projects",
  },
  library: {
    slug: "library",
    title: "Your library",
    eyebrow: "A home for your work",
    description: "Browse the documents, code, and artifacts you create across Artex.",
    status: "Planned",
    detail: "Artifact storage, previews, and downloads will be added with the project and file services. This page does not contain sample files.",
    icon: "library",
  },
  explore: {
    slug: "explore",
    title: "Explore Artex",
    eyebrow: "Make the workspace yours",
    description: "Discover the models, tools, and capabilities available to your workspace.",
    status: "In progress",
    detail: "The workspace foundation is taking shape. Provider, tool, and plugin catalogs will appear here once their real connections are implemented.",
    icon: "explore",
  },
  plugins: {
    slug: "plugins",
    title: "Plugins",
    eyebrow: "Extend with care",
    description: "Bring reviewed integrations and specialized capabilities into your workspace.",
    status: "Planned",
    detail: "Plugin installation and execution are not enabled. Untrusted extensions will require explicit permissions and isolated execution before they are supported.",
    icon: "plugins",
  },
  tools: {
    slug: "tools",
    title: "Tools & integrations",
    eyebrow: "Connected, with your permission",
    description: "Give Artex access to useful services through a clear, auditable permission model.",
    status: "Planned",
    detail: "No external integrations are connected in this build. Connectors will be added only with server-side credentials, scoped permissions, and visible execution history.",
    icon: "tools",
  },
  providers: {
    slug: "providers",
    title: "AI providers",
    eyebrow: "Server-managed model access",
    description: "Artex currently supports one operator-configured NVIDIA NIM model.",
    status: "NVIDIA NIM",
    detail: "Provider access is server-side only; configure the operator-managed NVIDIA API key in the deployment environment.",
    icon: "providers",
  },
  "agent-tasks": {
    slug: "agent-tasks",
    title: "Agent tasks",
    eyebrow: "Visible work, verifiable results",
    description: "Review plans, progress, approvals, commands, and outcomes for autonomous work.",
    status: "Planned",
    detail: "There is no agent executor in this build. Tasks, commands, and results are not fabricated or run on the application server.",
    icon: "tasks",
  },
  settings: {
    slug: "settings",
    title: "Settings",
    eyebrow: "A workspace that feels like yours",
    description: "Adjust the appearance of this workspace preview.",
    status: "Available",
    detail: "Appearance is stored locally in this browser. Account, provider, security, and workspace settings need authenticated backend services and are not available yet.",
    icon: "settings",
  },
};

export function filterCommands(commands: WorkspaceCommand[], query: string): WorkspaceCommand[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return commands;

  const terms = normalizedQuery.split(/\s+/).filter(Boolean);
  return commands.filter((command) => {
    const searchableText = [
      command.label,
      command.description,
      ...command.keywords,
    ]
      .join(" ")
      .toLocaleLowerCase();

    return terms.every((term) => searchableText.includes(term));
  });
}

export function getSectionContent(slug: string): SectionContent | undefined {
  return Object.hasOwn(SECTION_CONTENT, slug) ? SECTION_CONTENT[slug] : undefined;
}

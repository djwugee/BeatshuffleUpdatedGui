"use client"

import { cn } from "@/lib/utils"
import {
  MessageSquare,
  AudioWaveform,
  Cpu,
  Newspaper,
  GitBranch,
  Activity,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
} from "lucide-react"
import { useTheme } from "next-themes"
import { useState } from "react"

export type ModuleId =
  | "chat"
  | "audio"
  | "inference"
  | "news"
  | "workflow"
  | "performance"

interface NavItem {
  id: ModuleId
  label: string
  icon: React.ComponentType<{ className?: string }>
  description: string
}

const navItems: NavItem[] = [
  {
    id: "chat",
    label: "AI Chat",
    icon: MessageSquare,
    description: "LLM-powered conversations",
  },
  {
    id: "audio",
    label: "Audio DSP",
    icon: AudioWaveform,
    description: "GPU-accelerated processing",
  },
  {
    id: "inference",
    label: "Inference",
    icon: Cpu,
    description: "WebGPU compute engine",
  },
  {
    id: "news",
    label: "News AI",
    icon: Newspaper,
    description: "Feed analysis & summary",
  },
  {
    id: "workflow",
    label: "Workflows",
    icon: GitBranch,
    description: "Pipeline orchestration",
  },
  {
    id: "performance",
    label: "Monitor",
    icon: Activity,
    description: "System performance",
  },
]

interface AppSidebarProps {
  activeModule: ModuleId
  onModuleChange: (id: ModuleId) => void
}

export function AppSidebar({ activeModule, onModuleChange }: AppSidebarProps) {
  const [collapsed, setCollapsed] = useState(false)
  const { theme, setTheme } = useTheme()

  return (
    <aside
      className={cn(
        "flex flex-col border-r border-border bg-sidebar transition-all duration-200",
        collapsed ? "w-16" : "w-60"
      )}
    >
      <div className="flex items-center justify-between border-b border-border p-3">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
              <AudioWaveform className="h-4 w-4 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-foreground">
                Beatshuffle
              </h1>
              <p className="text-[10px] text-muted-foreground">
                WebGPU Workstation
              </p>
            </div>
          </div>
        )}
        {collapsed && (
          <div className="mx-auto flex h-8 w-8 items-center justify-center rounded-md bg-primary">
            <AudioWaveform className="h-4 w-4 text-primary-foreground" />
          </div>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            "flex h-6 w-6 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground",
            collapsed && "mx-auto mt-2"
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5" />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      <nav className="flex-1 p-2" aria-label="Main navigation">
        <ul className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeModule === item.id
            return (
              <li key={item.id}>
                <button
                  onClick={() => onModuleChange(item.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                  aria-current={isActive ? "page" : undefined}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-primary" : "text-muted-foreground"
                    )}
                  />
                  {!collapsed && (
                    <div className="flex flex-col items-start">
                      <span className="font-medium">{item.label}</span>
                      <span className="text-[10px] text-muted-foreground">
                        {item.description}
                      </span>
                    </div>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="border-t border-border p-2">
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <Moon className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          {!collapsed && <span>Toggle Theme</span>}
        </button>
      </div>
    </aside>
  )
}

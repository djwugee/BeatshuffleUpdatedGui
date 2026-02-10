"use client"

import { useState, Suspense, lazy } from "react"
import { AppSidebar, type ModuleId } from "@/components/app-sidebar"

const ChatModule = lazy(() => import("@/components/modules/chat-module"))
const AudioModule = lazy(() => import("@/components/modules/audio-module"))
const InferenceModule = lazy(
  () => import("@/components/modules/inference-module")
)
const NewsModule = lazy(() => import("@/components/modules/news-module"))
const WorkflowModule = lazy(
  () => import("@/components/modules/workflow-module")
)
const PerformanceModule = lazy(
  () => import("@/components/modules/performance-module")
)

function ModuleLoader() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm text-muted-foreground">Loading module...</p>
      </div>
    </div>
  )
}

const moduleMap: Record<ModuleId, React.LazyExoticComponent<() => JSX.Element>> =
  {
    chat: ChatModule,
    audio: AudioModule,
    inference: InferenceModule,
    news: NewsModule,
    workflow: WorkflowModule,
    performance: PerformanceModule,
  }

export default function HomePage() {
  const [activeModule, setActiveModule] = useState<ModuleId>("chat")

  const ActiveComponent = moduleMap[activeModule]

  return (
    <div className="flex h-screen overflow-hidden">
      <AppSidebar
        activeModule={activeModule}
        onModuleChange={setActiveModule}
      />
      <main className="flex-1 overflow-hidden">
        <Suspense fallback={<ModuleLoader />}>
          <ActiveComponent />
        </Suspense>
      </main>
    </div>
  )
}

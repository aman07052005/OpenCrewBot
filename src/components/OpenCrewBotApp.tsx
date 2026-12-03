"use client";

import clsx from "clsx";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from "react";
import { api } from "@/lib/client/api";
import { initialState, reducer, type Action, type AppState } from "@/lib/client/store";
import type { ConversationId, ServerEvent } from "@/lib/shared/types";
import { Sidebar } from "./Sidebar";
import { ChatView } from "./ChatView";
import { Inspector } from "./Inspector";
import { NewBotDrawer } from "./BotForms";
import { NewRoomDrawer } from "./RoomForms";
import { SettingsPanel } from "./SettingsPanel";
import { ConnectionsPanel } from "./ConnectionsPanel";
import { MemoryManager } from "./MemoryManager";
import { ExecutionDashboard } from "./ExecutionDashboard";
import { SkillsManager } from "./SkillsManager";
import { ApprovalsManager } from "./ApprovalsManager";
import { ScheduledWorkflowsManager } from "./ScheduledWorkflowsManager";
import { ModelsManager } from "./ModelsManager";
import { PublicDemoDirectory, PublicDemoSkills } from "./PublicDemoExplore";
import { resolvePublicDemoDestination } from "@/lib/shared/public-demo-navigation";

/** Modal sheets. Editing an existing bot or room happens in the inspector instead. */
export type Panel = { kind: "new-bot" } | { kind: "new-room" } | { kind: "settings" } | { kind: "connections" } | { kind: "memory" } | null;

/** Bots use details/memory/browser; rooms use members/settings. */
export type InspectorTab = "details" | "memory" | "browser" | "members" | "settings";
export interface InspectorState {
  open: boolean;
  tab: InspectorTab;
}

interface AppContext {
  state: AppState;
  dispatch: Dispatch<Action>;
  open: (id: ConversationId | null) => void;
  openExecutions: (runId?: string) => void;
  openSkills: () => void;
  openApprovals: () => void;
  openSchedules: () => void;
  openModels: () => void;
  openDirectory: (kind: "bot" | "room", id: string) => void;
  refresh: () => Promise<void>;
  setPanel: (panel: Panel) => void;
  inspector: InspectorState;
  setInspector: (next: InspectorState) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toast: (message: string) => void;
}

const Ctx = createContext<AppContext | null>(null);

export function useApp(): AppContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp outside OpenCrewBotApp");
  return ctx;
}

function remember(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be unavailable
  }
}

function recall<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

const isWide = () => window.matchMedia("(min-width: 1280px)").matches;

export function OpenCrewBotApp() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [executionTarget, setExecutionTarget] = useState<string | null>(null);
  const [directoryTarget, setDirectoryTarget] = useState<{ kind: "bot" | "room"; id: string } | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [inspector, setInspectorState] = useState<InspectorState>({ open: false, tab: "details" });
  const [sidebarOpen, setSidebarState] = useState(true);
  const [toastText, setToastText] = useState<string | null>(null);
  const activeRef = useRef<ConversationId | null>(null);
  useEffect(() => {
    activeRef.current = state.active;
  }, [state.active]);

  // Layout preferences are read after mount so the server render stays stable.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage
    setInspectorState({ open: isWide() && recall("opencrewbot:inspector", true), tab: "details" });
    setSidebarState(recall("opencrewbot:sidebar", true));
  }, []);

  const setInspector = useCallback((next: InspectorState) => {
    setInspectorState(next);
    if (isWide()) remember("opencrewbot:inspector", next.open);
  }, []);

  const setSidebarOpen = useCallback((open: boolean) => {
    setSidebarState(open);
    remember("opencrewbot:sidebar", open);
  }, []);

  const toast = useCallback((message: string) => {
    setToastText(message);
    window.setTimeout(() => setToastText((t) => (t === message ? null : t)), 4000);
  }, []);

  const refresh = useCallback(async () => {
    const data = await api.bootstrap();
    dispatch({ type: "bootstrap", ...data });
  }, []);

  const loadTranscript = useCallback(
    async (id: ConversationId) => {
      try {
        const { messages, running } = await api.messages(id);
        dispatch({ type: "transcript", id, messages, running });
      } catch (error) {
        toast(error instanceof Error ? error.message : "Couldn't load messages.");
      }
    },
    [toast],
  );

  const open = useCallback(
    (id: ConversationId | null) => {
      dispatch({ type: "open", id });
      if (id) {
        void loadTranscript(id);
        if (window.location.hash !== `#${id}`) window.history.replaceState(null, "", `#${id}`);
      } else {
        window.history.replaceState(null, "", window.location.pathname);
      }
    },
    [loadTranscript],
  );

  const openExecutions = useCallback((runId?: string) => {
    setExecutionTarget(runId ?? null);
    dispatch({ type: "view", view: "executions" });
    const hash = runId ? `#executions:${encodeURIComponent(runId)}` : "#executions";
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
  }, []);
  const openSkills = useCallback(() => {
    dispatch({ type: "view", view: "skills" });
    if (window.location.hash !== "#skills") window.history.replaceState(null, "", "#skills");
  }, []);
  const openApprovals = useCallback(() => { dispatch({ type: "view", view: "approvals" }); if (window.location.hash !== "#approvals") window.history.replaceState(null, "", "#approvals"); }, []);
  const openSchedules = useCallback(() => { dispatch({ type: "view", view: "schedules" }); if (window.location.hash !== "#schedules") window.history.replaceState(null, "", "#schedules"); }, []);
  const openModels = useCallback(() => { dispatch({ type: "view", view: "models" }); if (window.location.hash !== "#models") window.history.replaceState(null, "", "#models"); }, []);
  const openDirectory = useCallback((kind: "bot" | "room", id: string) => {
    if (state.status?.publicDemo !== true) return;
    setDirectoryTarget({ kind, id });
    dispatch({ type: "view", view: "directory" });
    const hash = `#${kind === "bot" ? "agents" : "rooms"}/${encodeURIComponent(id)}`;
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
  }, [state.status?.publicDemo]);

  useEffect(() => {
    if (!state.loaded || !state.status?.publicDemo) return;
    const onLocationChange = () => {
      const destination = resolvePublicDemoDestination(window.location.hash, new Set(state.bots.map((bot) => bot.id)), new Set(state.rooms.map((room) => room.id)));
      if (window.location.hash !== destination.hash) window.history.replaceState(null, "", `${window.location.pathname}${destination.hash}`);
      setExecutionTarget(destination.view === "executions" ? destination.runId : null);
      setDirectoryTarget(destination.view === "directory" ? { kind: destination.kind, id: destination.id } : null);
      dispatch({ type: "view", view: destination.view });
    };
    window.addEventListener("hashchange", onLocationChange);
    window.addEventListener("popstate", onLocationChange);
    return () => { window.removeEventListener("hashchange", onLocationChange); window.removeEventListener("popstate", onLocationChange); };
  }, [state.loaded, state.status?.publicDemo, state.bots, state.rooms]);

  // First load: data, then the conversation from the URL (or the first pinned bot on wide screens).
  useEffect(() => {
    (async () => {
      // Back from a Composio sign-in: say so, let bots reload their app tools, tidy the URL.
      try {
        const data = await api.bootstrap();
        dispatch({ type: "bootstrap", ...data });
        let fromHash = window.location.hash.slice(1);
        try { fromHash = decodeURIComponent(fromHash); } catch { fromHash = ""; }
        if (data.status.publicDemo) {
          const destination = resolvePublicDemoDestination(window.location.hash, new Set(data.bots.map((item) => item.id)), new Set(data.rooms.map((item) => item.id)));
          setExecutionTarget(destination.view === "executions" ? destination.runId : null);
          setDirectoryTarget(destination.view === "directory" ? { kind: destination.kind, id: destination.id } : null);
          dispatch({ type: "view", view: destination.view });
          if (window.location.hash !== destination.hash) window.history.replaceState(null, "", `${window.location.pathname}${destination.hash}`);
          return;
        }
        const params = new URLSearchParams(window.location.search);
        const connected = params.get("connected");
        if (connected) {
          const ok = params.get("status") !== "failed";
          toast(ok ? `${connected.charAt(0).toUpperCase()}${connected.slice(1)} connected. Switch it on for a bot in its Details.` : `Connecting ${connected} didn't finish.`);
          if (ok) void api.connectionsChanged().catch(() => {});
          window.history.replaceState(null, "", window.location.pathname + window.location.hash);
          setPanel({ kind: "connections" });
        }
        const ids = new Set(data.conversations.map((c) => c.id));
        if (fromHash === "skills") dispatch({ type: "view", view: "skills" });
        else if (fromHash === "approvals") dispatch({ type: "view", view: "approvals" });
        else if (fromHash === "schedules") dispatch({ type: "view", view: "schedules" });
        else if (fromHash === "models") dispatch({ type: "view", view: "models" });
        else if (fromHash === "executions" || fromHash.startsWith("executions:")) {
          setExecutionTarget(fromHash.startsWith("executions:") ? fromHash.slice("executions:".length) : null);
          dispatch({ type: "view", view: "executions" });
        }
        else if (fromHash && ids.has(fromHash)) open(fromHash);
        else if (window.matchMedia("(min-width: 768px)").matches) {
          const bot = data.bots.find((b) => b.pinned) ?? data.bots[0];
          const room = data.rooms.find((r) => r.pinned) ?? data.rooms[0];
          if (bot) open(`dm:${bot.id}`);
          else if (room) open(`room:${room.id}`);
        }
      } catch (error) {
        toast(error instanceof Error ? error.message : "Couldn't reach the server.");
      }
    })();
  }, [open, toast]);

  // One live stream for everything. After a drop, resync what we may have missed.
  useEffect(() => {
    if (!state.loaded || state.status?.publicDemo) return;
    let dropped = false;
    let refetch: number | undefined;
    const source = new EventSource("/api/events");
    source.onopen = () => {
      if (!dropped) return;
      dropped = false;
      void refresh();
      if (activeRef.current) void loadTranscript(activeRef.current);
    };
    source.onerror = () => {
      dropped = true;
    };
    source.onmessage = (e) => {
      const event = JSON.parse(e.data) as ServerEvent;
      dispatch({ type: "event", event });
      if (event.type === "bots-changed" || event.type === "rooms-changed") {
        window.clearTimeout(refetch);
        refetch = window.setTimeout(() => void refresh(), 150);
      }
    };
    return () => source.close();
  }, [refresh, loadTranscript, state.loaded, state.status?.publicDemo]);

  // Reading a conversation that gets new replies keeps it read on the server too.
  const activeUnreadMarker = state.active ? state.transcripts[state.active]?.length : 0;
  useEffect(() => {
    if (!state.status?.publicDemo && state.active && document.visibilityState === "visible") void api.read(state.active).catch(() => {});
  }, [state.active, activeUnreadMarker, state.status?.publicDemo]);

  const value = useMemo(
    () => ({ state, dispatch, open, openExecutions, openSkills, openApprovals, openSchedules, openModels, openDirectory, refresh, setPanel, inspector, setInspector, sidebarOpen, setSidebarOpen, toast }),
    [state, open, openExecutions, openSkills, openApprovals, openSchedules, openModels, openDirectory, refresh, inspector, setInspector, sidebarOpen, setSidebarOpen, toast],
  );
  const showInspector = state.view === "chat" && inspector.open && Boolean(state.active);

  return (
    <Ctx.Provider value={value}>
      <div className="flex h-full w-full bg-app">
        <div
          className={clsx(
            "h-full shrink-0 border-r border-line",
            state.view === "executions" || state.view === "skills" || state.view === "directory" || state.view === "approvals" || state.view === "schedules" || state.view === "models" ? "hidden md:flex md:w-[312px]" : state.active ? "hidden" : "flex w-full",
            sidebarOpen ? "md:flex md:w-[312px]" : "md:hidden",
          )}
        >
          <Sidebar />
        </div>
        <main className={clsx("relative h-full min-w-0 flex-1", state.view === "executions" || state.view === "skills" || state.view === "directory" || state.view === "approvals" || state.view === "schedules" || state.view === "models" || state.active ? "flex" : "hidden md:flex")}>
          {state.view === "executions" ? <ExecutionDashboard key={executionTarget ?? "all"} initialRunId={executionTarget} /> : state.view === "skills" ? (state.status?.publicDemo ? <PublicDemoSkills /> : <SkillsManager />) : state.view === "directory" && state.status?.publicDemo ? <PublicDemoDirectory target={directoryTarget} bots={state.bots} rooms={state.rooms} /> : state.view === "approvals" ? <ApprovalsManager /> : state.view === "schedules" ? <ScheduledWorkflowsManager /> : state.view === "models" ? <ModelsManager /> : <ChatView />}
        </main>
        {showInspector && (
          <>
            <button
              aria-label="Close details"
              className="fixed inset-0 z-30 bg-black/50 xl:hidden"
              onClick={() => setInspector({ ...inspector, open: false })}
            />
            <div className="fixed inset-y-0 right-0 z-30 w-full max-w-[400px] border-l border-line shadow-pop xl:static xl:z-auto xl:w-[380px] xl:max-w-none xl:shadow-none">
              <Inspector />
            </div>
          </>
        )}
      </div>
      {panel?.kind === "new-bot" && <NewBotDrawer onClose={() => setPanel(null)} />}
      {panel?.kind === "new-room" && <NewRoomDrawer onClose={() => setPanel(null)} />}
      {panel?.kind === "settings" && <SettingsPanel onClose={() => setPanel(null)} />}
      {panel?.kind === "memory" && <MemoryManager onClose={() => setPanel(null)} />}
      {panel?.kind === "connections" && <ConnectionsPanel onClose={() => setPanel(null)} />}
      {toastText && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-raised-2 px-4 py-2.5 text-[13.5px] text-ink shadow-pop ring-1 ring-line-strong"
        >
          {toastText}
        </div>
      )}
    </Ctx.Provider>
  );
}

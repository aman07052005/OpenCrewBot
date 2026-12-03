"use client";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import type { ModelProviderStatus, ModelUsageRecord } from "@/lib/shared/types";
import { Button, Field, inputClass } from "./ui";
import { useApp } from "./OpenCrewBotApp";

const money = (value: number | null) => value === null ? "Unknown" : `$${value.toFixed(4)} est.`;

export function ModelsManager() {
  const { toast, state } = useApp();
  const [providers, setProviders] = useState<ModelProviderStatus[]>([]);
  const [usage, setUsage] = useState<ModelUsageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [providerId, setProviderId] = useState<"nebius" | "openai-compatible" | "tavily" | "browserbase" | "typesafe">("nebius");
  const [apiKey, setApiKey] = useState("");
  const [baseURL, setBaseURL] = useState("https://api.openai.com/v1");
  const [modelIds, setModelIds] = useState("");
  const [projectId, setProjectId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [providerResponse, usageResponse] = await Promise.all([api.modelProviders(), api.modelUsage(100)]);
      setProviders(providerResponse.providers);
      setUsage(usageResponse.usage);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not load model data.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load workspace model settings on entry.
  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(
    () => usage.filter((row) => row.usageKind !== "simulated").reduce(
      (out, row) => ({
        input: out.input + (row.inputTokens ?? 0),
        output: out.output + (row.outputTokens ?? 0),
        cost: out.cost + (row.estimatedCostUsd ?? 0),
        known: out.known + (row.totalTokens === null ? 0 : 1),
        priced: out.priced + (row.estimatedCostUsd === null ? 0 : 1),
      }),
      { input: 0, output: 0, cost: 0, known: 0, priced: 0 },
    ),
    [usage],
  );

  const verify = async (id: ModelProviderStatus["id"]) => {
    if (id !== "nebius" && id !== "openai-compatible" && id !== "ollama") return;
    try {
      const result = await api.verifyModelProvider(id);
      toast(`Connection verified; ${result.verification.models.length} allowed models returned.`);
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Provider verification failed.");
    }
  };

  const saveCredentials = async () => {
    try {
      setSaving(true);
      if (providerId === "nebius") {
        await api.saveVisitorProvider({ providerId, apiKey });
      } else if (providerId === "openai-compatible") {
        const models = modelIds.split(/[\n,]/).map((value) => value.trim()).filter(Boolean);
        await api.saveVisitorProvider({ providerId, apiKey, baseURL, models });
      } else if (providerId === "browserbase") {
        await api.saveVisitorProvider({ providerId, apiKey, ...(projectId ? { projectId } : {}) });
      } else {
        await api.saveVisitorProvider({ providerId, apiKey });
      }
      setApiKey("");
      setProjectId("");
      toast("Provider credentials saved encrypted for this visitor workspace.");
      await load();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not save provider credentials.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="h-full w-full overflow-y-auto bg-app p-5 md:p-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold">Models & usage</h1>
            <p className="text-sm text-mute">{state.status?.visitorWorkspace ? "Your provider settings and this workspace's inference history." : "Owner-configured providers and persistent inference accounting."} Totals cover the latest 100 attempts; simulated usage is excluded.</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={14} /> Refresh</Button>
        </div>

        {state.status?.visitorWorkspace && (
          <div className="rounded-2xl bg-side p-4 ring-1 ring-line">
            <h2 className="font-semibold">Connect your model provider</h2>
            <p className="mt-1 text-xs leading-relaxed text-mute">MOCK is ready without credentials. Add your own API key to enable LIVE models. Keys are encrypted in this workspace and never sent to other visitors. The Railway administrator must set OPENCREWBOT_CREDENTIALS_KEY.</p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Provider">
                <select className={inputClass} value={providerId} onChange={(event) => setProviderId(event.target.value as typeof providerId)}>
                  <option value="nebius">Nebius Token Factory</option>
                  <option value="openai-compatible">OpenAI-compatible API</option>
                  <option value="tavily">Tavily web search</option>
                  <option value="browserbase">Browserbase</option>
                  <option value="typesafe">TypeSafe (Jev)</option>
                </select>
              </Field>
              <Field label="Provider API key">
                <input className={inputClass} type="password" autoComplete="new-password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Stored encrypted for this workspace" />
              </Field>
              {providerId === "openai-compatible" && <>
                <Field label="HTTPS API base URL"><input className={inputClass} value={baseURL} onChange={(event) => setBaseURL(event.target.value)} placeholder="https://api.openai.com/v1" /></Field>
                <Field label="Allowed model IDs" hint="Comma or newline separated. Only these models can be selected.">
                  <textarea className={inputClass} rows={3} value={modelIds} onChange={(event) => setModelIds(event.target.value)} placeholder="gpt-4.1-mini" />
                </Field>
              </>}
              {providerId === "browserbase" && <Field label="Browserbase project ID (optional)"><input className={inputClass} value={projectId} onChange={(event) => setProjectId(event.target.value)} placeholder="Project ID" /></Field>}
            </div>
            <div className="mt-3 flex justify-end"><Button onClick={() => void saveCredentials()} disabled={saving || apiKey.trim().length < 8}>{saving ? "Saving…" : "Save credentials"}</Button></div>
            <p className="mt-3 text-xs text-mute">Your saved integration keys: web search {state.status?.keys.tavily ? "ready" : "not connected"}, Browserbase {state.status?.keys.browserbase ? "ready" : "not connected"}, TypeSafe {state.status?.keys.jev ? "ready" : "not connected"}. Gmail and GitHub connect through Composio account authorization.</p>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-4">
          <Metric label="Reported input" value={String(totals.input)} />
          <Metric label="Reported output" value={String(totals.output)} />
          <Metric label="Estimated API cost" value={money(totals.priced ? totals.cost : null)} />
          <Metric label="Known usage rows" value={`${totals.known}/${usage.filter((row) => row.usageKind !== "simulated").length}`} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {providers.map((provider) => (
            <article key={provider.id} className="rounded-2xl bg-side p-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="font-semibold">{provider.name}</h2><p className="text-xs text-mute">{provider.kind} · {provider.status}</p></div>
                {(provider.id === "ollama" || provider.id === "openai-compatible" || provider.id === "nebius") && provider.status !== "unconfigured" && <Button size="sm" onClick={() => void verify(provider.id)}>Verify connection</Button>}
              </div>
              <p className="mt-3 text-xs text-mute">{provider.models.length ? provider.models.map((model) => model.id).join(", ") : "No allowed models configured."}</p>
              {provider.error && <p className="mt-2 text-xs text-danger">{provider.error}</p>}
            </article>
          ))}
        </div>

        <div className="rounded-2xl bg-side p-4 ring-1 ring-line">
          <h2 className="font-semibold">Recent inference attempts</h2>
          {usage.length ? <div className="mt-3 space-y-2">{usage.map((row) => (
            <div key={row.id} className="rounded-xl bg-raised p-3 text-xs">
              <span className="font-medium">{row.providerId} / {row.model}</span>
              <span className="ml-2 text-mute">{row.success ? "success" : "failed"} · fallback {row.fallbackAttempt} · {row.usageKind}</span>
              <span className="ml-2 text-mute">{row.totalTokens === null ? "usage unknown" : `${row.totalTokens} tokens`} · {money(row.estimatedCostUsd)}</span>
              <p className="mt-1 text-mute">{row.routingReason}</p>
              {row.error && <p className="mt-1 text-danger">{row.error}</p>}
            </div>
          ))}</div> : <p className="mt-3 text-sm text-mute">No inference attempts yet. MOCK usage is recorded as simulated.</p>}
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-side p-4 ring-1 ring-line"><p className="text-xs text-mute">{label}</p><p className="mt-1 text-lg font-semibold">{value}</p></div>;
}

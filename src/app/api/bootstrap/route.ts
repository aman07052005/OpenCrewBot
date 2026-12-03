import { connection } from "next/server";
import { appStatus } from "@/lib/server/config";
import { listBots, listRooms } from "@/lib/server/db";
import { handle } from "@/lib/server/http";
import { listModels } from "@/lib/server/models";
import { summaries } from "@/lib/server/service";
import { liveViews } from "@/lib/server/browserbase";
import { hasConfiguredLiveProvider } from "@/lib/server/model-routing";
import { visitorProviderStatus } from "@/lib/server/provider-credentials";

export async function GET() {
  await connection();
  return handle(async () => {
    const publicDemo = process.env.OPENCREWBOT_PUBLIC_DEMO === "1";
    const [bots, rooms, conversations, models] = await Promise.all([listBots(), listRooms(), summaries(), listModels()]);
    const status = appStatus();
    if (publicDemo) {
      // Never report host credentials, paths, or process environment to a visitor.
      const visitorProviders = await visitorProviderStatus();
      status.mock = !await hasConfiguredLiveProvider();
      const { keys } = await import("@/lib/server/config");
      status.keys = { nebius: visitorProviders.nebius.configured, tavily: keys.tavily(), jev: keys.jev(), browserbase: keys.browserbase(), composio: Boolean(process.env.COMPOSIO_API_KEY) };
      status.dataDir = "";
      status.visitorWorkspace = true;
    }
    // Omit the public-demo UI flag so visitors use the normal application interface.
    return { status, bots, rooms, conversations, models, liveViews: publicDemo ? {} : liveViews() };
  });
}

interface Env {
  GITHUB_TOKEN: string;
  GITHUB_OWNER: string;
  GITHUB_REPO: string;
  WORKFLOW_FILE: string;
  GITHUB_REF: string;
}

async function triggerDailyPublish(env: Env): Promise<Response> {
  const url = `https://api.github.com/repos/${env.GITHUB_OWNER}/${env.GITHUB_REPO}/actions/workflows/${env.WORKFLOW_FILE}/dispatches`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "fiblets-daily-publish-worker",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: env.GITHUB_REF || "main" }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`GitHub dispatch failed (${resp.status}): ${errText}`);
  }
  return new Response(`Dispatched ${env.WORKFLOW_FILE} on ${env.GITHUB_OWNER}/${env.GITHUB_REPO}`, { status: 200 });
}

export default {
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(triggerDailyPublish(env));
  },

  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === "/trigger" && request.method === "POST") {
      return triggerDailyPublish(env);
    }
    return new Response("fiblets-daily-publish cron worker (6:00 PM IST / 12:30 UTC)", { status: 200 });
  },
};

/**
 * The deployer: runs FeltKit's own deployment for a verified artifact, on this (trusted) host, and reports what the
 * platform answered. It is a thin adapter: every platform step is a FeltKit command, invoked with its supported
 * arguments, in the deployment's own directory.
 *
 *   1. Materialize: the artifact's files come from FeltDB (deploy:materials); each file's SHA-256 and the artifact's
 *      digest are checked against the deployment record before anything runs.
 *   2. Validate: `npm install`, then `feltkit deploy --target <platform>`, which builds the backend and frontend and
 *      boots the production build against throwaway state to prove it serves. Artifact-only targets end here (built).
 *   3. Deploy: `feltkit vercel|cloudflare|fly deploy --dir <artifact>` (AppBoundry: `feltkit deploy --target
 *      appboundry` uploads and deploys in step 2). The platform's token is set in that one process's environment and
 *      nowhere else; the deployed app's FeltDB settings go in a private `--from` file deleted right after.
 *   4. Report: ready only with the URL the platform gave (FeltKit's printout and .feltkit/deployment.json); failed
 *      with FeltKit's or the platform's own words; unknown when the host stopped mid-deploy. Logs are scrubbed of every
 *      credential value and of one-time sign-in links before they are stored.
 *
 * Credentials (FeltKit custody; FELTKIT_CREDENTIAL_<ID> in production): vercel, cloudflare, fly, appboundry (tokens)
 * and deploy-feltdb (the deployed app's FELTDB_* settings, as .env lines). The fleet, FX guests, room messages, model
 * prompts and the artifact's sources never see them. Child processes get a minimal environment: never this host's own
 * FELTKIT_* or model keys (FeltKit's env upload would otherwise pick FELTKIT_CREDENTIAL_* up from the environment).
 */
import { defineComponent, type ComponentContext, type ComponentWorkItem } from "@feltdb/feltkit/server";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

type Material = {
  status: string;
  environment: "preview" | "production";
  target: { platform: string; name: string; projectId?: string; orgId?: string; flyOrg?: string; cloudflareAccountId?: string; appboundryUrl?: string; appboundryHost?: string };
  digest: string;
  expected: Array<{ path: string; sha256: string; bytes: number }>;
  files: Array<{ path: string; sha256: string; text: string }>;
  url: string | null;
  inspectorUrl: string | null;
  providerDeploymentId: string | null;
};
type Run = { code: number | null; output: string; timedOut: boolean };

const REMOTE_DEPLOY = new Set(["vercel", "cloudflare", "fly"]);
const MANAGED_DATA = new Set(["vercel", "cloudflare", "hosted"]);
const TOKEN: Record<string, { credential: string; env: string } | undefined> = {
  vercel: { credential: "vercel", env: "VERCEL_TOKEN" },
  cloudflare: { credential: "cloudflare", env: "CLOUDFLARE_API_TOKEN" },
  fly: { credential: "fly", env: "FLY_API_TOKEN" },
  appboundry: { credential: "appboundry", env: "APPBOUNDRY_TOKEN" },
};
/** The host settings a child process may see: tools, network (proxy, CA) and FeltKit's supported CLI overrides. */
const PASS = /^(PATH|HOME|TMPDIR|LANG|LC_ALL|TERM|HTTPS?_PROXY|https?_proxy|NO_PROXY|no_proxy|NODE_EXTRA_CA_CERTS|SSL_CERT_FILE|npm_config_cache|npm_config_registry|FELTKIT_(VERCEL|FLY|WRANGLER|DOCKER)_CLI)$/;
const STEP_TIMEOUT = { install: 10 * 60_000, build: 10 * 60_000, deploy: Number(process.env.DEPLOYER_DEPLOY_TIMEOUT_MS) || 20 * 60_000, inspect: 2 * 60_000 };

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

function digestOf(files: Array<{ path: string; sha256: string }>) {
  return sha256([...files].sort((a, b) => a.path.localeCompare(b.path)).map((f) => `${f.path}\0${f.sha256}\n`).join(""));
}

function run(command: string, args: string[], cwd: string, env: Record<string, string>, timeoutMs: number): Promise<Run> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    let timedOut = false;
    const keep = (chunk: Buffer) => { output = (output + chunk.toString("utf8")).slice(-200_000); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const timer = setTimeout(() => { timedOut = true; child.kill("SIGTERM"); }, timeoutMs);
    child.once("error", (e) => { clearTimeout(timer); resolve({ code: null, output: `${output}\n${e.message}`, timedOut }); });
    child.once("exit", (code) => { clearTimeout(timer); resolve({ code, output, timedOut }); });
  });
}

/** Remove secrets from text that will be stored: credential values, and lines with one-time sign-in material. */
function scrub(text: string, secrets: string[]) {
  let out = text.replace(/\x1b\[[0-9;]*m/g, "");
  for (const v of secrets) if (v && v.length >= 4) out = out.split(v).join("[redacted]");
  return out
    .split("\n")
    .filter((l) => !/\/_feltkit\/[^\s]*#|session token|paste this|token=|grant=/i.test(l))
    .join("\n");
}

/** The URL FeltKit reported for the deployment: its own printout, then what it recorded in .feltkit/deployment.json. */
function deployedUrl(platform: string, output: string, projectDir: string): string | null {
  const said = /(?:Preview deployed|Live|Deployed):\s+(https:\/\/[^\s]+)/.exec(output.replace(/\x1b\[[0-9;]*m/g, ""));
  if (said) return said[1].replace(/\/$/, "");
  try {
    const rec = JSON.parse(readFileSync(join(projectDir, ".feltkit", "deployment.json"), "utf8"));
    if (rec?.target === platform && typeof rec.url === "string") return rec.url;
  } catch { /* not recorded */ }
  return null;
}

/** Vercel's inspector link ("Inspect: https://vercel.com/<team>/<project>/<id>") and the deployment id in it. */
function inspector(output: string): { inspectorUrl?: string; providerDeploymentId?: string } {
  const m = /Inspect:\s+(https:\/\/vercel\.com\/[^\s\]]+)/.exec(output);
  if (!m) return {};
  return { inspectorUrl: m[1], providerDeploymentId: m[1].split("/").filter(Boolean).pop() };
}

/** FeltKit's error code from its printout ("✗ CONFIGURATION: …"), when it gave one. */
function failureOf(output: string, fallback: string) {
  const clean = output.replace(/\x1b\[[0-9;]*m/g, "").trim();
  const code = /\b(CONFIGURATION|UNAUTHORIZED|FORBIDDEN|NOT_FOUND|UNAVAILABLE|INVALID_ARGUMENT|FAILED_PRECONDITION|UPSTREAM_REJECTED|INTERNAL)\b/.exec(clean)?.[1] ?? fallback;
  const lines = clean.split("\n").filter(Boolean);
  // The platform's or FeltKit's own error lines when there are any; else the end of the output.
  const errors = lines.filter((l) => /\b(error|failed|refused|denied|missing)\b|✗/i.test(l));
  return { code, message: ((errors.length ? errors : lines).slice(-6).join("\n") || fallback).slice(0, 2000) };
}

export default defineComponent(async (ctx: ComponentContext) => {
  const root = process.env.DEPLOYER_DIR ?? join(process.cwd(), ".feltkit", ctx.environment.name, "deployments");
  const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([k, v]) => PASS.test(k) && typeof v === "string")) as Record<string, string>;
  let stopped = false;
  let lastError: string | null = null;

  // In-flight deployments, on disk: written before a deployment starts, removed once it is settled. One left over
  // when this process starts was cut off by a stop: its outcome is unknown, and it is reported so right away (its
  // work item's lease may take much longer to expire). Never redeployed.
  const ledger = join(root, ".inflight");
  mkdirSync(ledger, { recursive: true });
  const enter = (id: string, tenantId?: string) => writeFileSync(join(ledger, `${id}.json`), JSON.stringify({ id, tenantId: tenantId ?? null }));
  const leave = (id: string) => rmSync(join(ledger, `${id}.json`), { force: true });
  for (const name of readdirSync(ledger).filter((n) => n.endsWith(".json"))) {
    try {
      const { id, tenantId } = JSON.parse(readFileSync(join(ledger, name), "utf8"));
      await ctx.call("deploy:settle", { id, status: "unknown", failure: { code: "OUTCOME_UNKNOWN", message: "The deployment host stopped while this ran. Reconcile it against the platform before deploying again." } }, tenantId ? { tenant: tenantId } : undefined);
    } catch (e) {
      ctx.log.warn(`deployer: could not report ${name} as unknown: ${e instanceof Error ? e.message : e}`);
    }
    rmSync(join(ledger, name), { force: true });
  }

  async function deploy(item: ComponentWorkItem, report: <T = unknown>(name: string, args: object) => Promise<T>) {
    const id = String((item.input as any).deploymentId);
    const m = await report<Material | null>("deploy:materials", { id });
    if (!m || m.status !== "requested") return;
    const dir = join(root, id);
    const src = join(dir, "src");
    const artifact = join(dir, "artifact");
    const secrets: string[] = [];
    const steps: string[] = [];
    let log = "";
    const settle = (status: "ready" | "built" | "failed" | "unknown", extra: Record<string, unknown> = {}) =>
      report("deploy:settle", { id, status, log: scrub(log, secrets).slice(-8000), ...extra });
    const fail = (code: string, message: string) => settle("failed", { failure: { code, message: scrub(message, secrets).slice(0, 2000) } });
    const progress = async (status: "validating" | "submitted", step: string, feltkit?: string) => {
      steps.push(step);
      const r = await report<{ proceed: boolean }>("deploy:progress", { id, status, step, ...(feltkit ? { feltkit } : {}) });
      return r.proceed;
    };

    // 1. Materialize the verified artifact and check it against the record.
    if (!(await progress("validating", "materialize and check digests"))) return;
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(src, { recursive: true });
    for (const f of m.files) {
      const rel = normalize(f.path).replace(/^(\.\.(\/|\\|$))+/, "");
      if (rel !== f.path || rel.startsWith("/") || rel.split("/").includes("..")) return fail("INVALID_ARGUMENT", `Refused a path outside the artifact: ${f.path}`);
      if (sha256(f.text) !== f.sha256) return fail("FAILED_PRECONDITION", `${f.path} does not match its recorded SHA-256; nothing was deployed.`);
      mkdirSync(dirname(join(src, rel)), { recursive: true });
      writeFileSync(join(src, rel), f.text);
    }
    if (m.files.length !== m.expected.length || digestOf(m.files) !== m.digest) return fail("FAILED_PRECONDITION", "The artifact's files do not match the deployment's digest; nothing was deployed.");

    // 2. Validate with FeltKit: install, then build and boot-check for the target.
    const platform = m.target.platform;
    const env = { ...baseEnv, CI: "1", NO_COLOR: "1", FORCE_COLOR: "0" };
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    const installed = await run(npm, ["install", "--no-audit", "--no-fund"], src, env, STEP_TIMEOUT.install);
    log += `$ npm install\n${installed.output.slice(-3000)}\n`;
    if (installed.code !== 0) return fail("UNAVAILABLE", `npm install failed (exit ${installed.code}):\n${installed.output.slice(-1500)}`);
    const pkgFile = join(src, "node_modules", "@feltdb", "feltkit", "package.json");
    if (!existsSync(pkgFile)) return fail("FAILED_PRECONDITION", "@feltdb/feltkit did not install: this is not a FeltKit application.");
    const pkg = JSON.parse(readFileSync(pkgFile, "utf8"));
    const bin = join(dirname(pkgFile), typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.feltkit);
    const feltkit = (args: string[], extra: Record<string, string>, timeout: number) => run(process.execPath, [bin, ...args], src, { ...env, ...extra }, timeout);

    // Credentials for this platform: only into the FeltKit process that needs them.
    const token = TOKEN[platform];
    const tokenValue = token ? await ctx.credential(token.credential) : null;
    if (token && !tokenValue) return fail("CONFIGURATION", `No ${token.credential} credential: an operator sets it with \`npx feltkit credential set ${token.credential}\` (FELTKIT_CREDENTIAL_${token.credential.toUpperCase()} in production).`);
    if (tokenValue) secrets.push(tokenValue);
    const platformEnv: Record<string, string> = token && tokenValue ? { [token.env]: tokenValue } : {};
    if (platform === "cloudflare" && m.target.cloudflareAccountId) platformEnv.CLOUDFLARE_ACCOUNT_ID = m.target.cloudflareAccountId;
    if (platform === "appboundry") {
      platformEnv.APPBOUNDRY_URL = m.target.appboundryUrl ?? "";
      if (m.target.appboundryHost) platformEnv.APPBOUNDRY_HOST = m.target.appboundryHost;
    }
    let fromFile: string | null = null;
    // The deployed app's FeltDB. FeltKit refuses to start an app whose contract differs from its FeltDB application's,
    // so every app EVE or a person deploys gets its own Managed FeltDB application, created from that artifact's
    // contract with the operator's feltdb.com account (credential feltdb-account). Without one, the fixed settings in
    // deploy-feltdb are used (they fit only an app with that exact contract).
    const account = MANAGED_DATA.has(platform) && platform !== "hosted" ? await ctx.credential("feltdb-account").catch(() => null) : null;
    if (MANAGED_DATA.has(platform) && platform !== "hosted" && !account) {
      const values = await ctx.credential("deploy-feltdb");
      if (!values) return fail("CONFIGURATION", "No FeltDB for the deployed app: set feltdb-account (a feltdb.com account, FELTDB_MANAGED_EMAIL=… FELTDB_MANAGED_PASSWORD=…; each deployment gets its own Managed FeltDB application) or deploy-feltdb (one application's FELTDB_URL, FELTDB_APPLICATION_ID, FELTDB_TOKEN).");
      // .env lines, or the same KEY=value pairs on one line (Studio's key field is one line), separated by spaces or ";".
      const pairs = values.split(/[\n;]+|\s+(?=[A-Z][A-Z0-9_]*=)/).map((l) => l.trim()).filter((l) => /^[A-Z][A-Z0-9_]*=/.test(l));
      if (!pairs.length) return fail("CONFIGURATION", "The deploy-feltdb credential holds no KEY=value settings (FELTDB_URL=… FELTDB_APPLICATION_ID=… FELTDB_TOKEN=…).");
      for (const pair of pairs) { const v = pair.split("=").slice(1).join("=").trim(); if (v) secrets.push(v); }
      fromFile = join(dir, "feltdb.env");
      writeFileSync(fromFile, `${pairs.join("\n")}\n`, { mode: 0o600 });
      chmodSync(fromFile, 0o600);
    }

    try {
      if (platform === "appboundry") {
        // FeltKit's AppBoundry target uploads and deploys in one step: this is the external effect.
        if (!(await progress("submitted", `feltkit deploy --target appboundry (@feltdb/feltkit ${pkg.version})`, pkg.version))) return;
        const r = await feltkit(["deploy", "--target", "appboundry", "--yes", "--out", artifact], platformEnv, STEP_TIMEOUT.deploy);
        log += `$ feltkit deploy --target appboundry\n${r.output}\n`;
        if (r.timedOut || r.code === null) return settle("unknown", { failure: { code: "OUTCOME_UNKNOWN", message: "The deployment was cut off; AppBoundry may have it. Reconcile before deploying again." } });
        if (r.code !== 0) return settle("failed", { failure: failureOf(scrub(r.output, secrets), "UNAVAILABLE") });
        const url = deployedUrl(platform, r.output, src);
        return url ? settle("ready", { url }) : settle("unknown", { failure: { code: "OUTCOME_UNKNOWN", message: "FeltKit reported success but no URL; reconcile with `feltkit status`." } });
      }

      const built = await feltkit(["deploy", "--target", platform, "--yes", "--out", artifact], {}, STEP_TIMEOUT.build);
      log += `$ feltkit deploy --target ${platform}\n${built.output.slice(-4000)}\n`;
      if (built.code !== 0) {
        // FeltKit's own words, from its first error on: what to fix (the worker and EVE read this).
        const clean = built.output.replace(/\x1b\[[0-9;]*m/g, "");
        const at = clean.search(/✗|Error:|error:/);
        return fail("FAILED_PRECONDITION", `FeltKit did not build and verify the artifact:\n${(at >= 0 ? clean.slice(at) : clean).trim().split("\n").slice(0, 25).join("\n").slice(0, 1800)}`);
      }
      if (!(await progress("validating", `feltkit deploy --target ${platform}: built and boot-verified (@feltdb/feltkit ${pkg.version})`, pkg.version))) return;
      if (!REMOTE_DEPLOY.has(platform)) return settle("built");

      if (account) {
        const made = await provisionFeltdb(account, artifact, join(dir, "feltdb"), id, env, secrets);
        log += made.log;
        if (!made.ok) return fail("UNAVAILABLE", `Managed FeltDB for this deployment could not be set up:\n${made.error}`);
        fromFile = made.envFile;
        if (!(await progress("validating", `feltdb init-managed + publish: Managed FeltDB application ${made.applicationId} from this artifact's contract`))) return;
      }

      // 3. Deploy with FeltKit's platform command. Vercel needs the project link `vercel link` would write.
      if (platform === "vercel") {
        mkdirSync(join(artifact, ".vercel"), { recursive: true });
        // What `vercel link` records, settings included: a project that has never been deployed needs them on its first
        // deployment (Vercel: "projectSettings is required for new projects"). FeltKit's artifact brings its own
        // container build (Dockerfile.vercel): framework "container" (Vercel builds that Dockerfile; null, "Other", publishes
        // an empty static site), with no build or install command.
        writeFileSync(join(artifact, ".vercel", "project.json"), JSON.stringify({ orgId: m.target.orgId, projectId: m.target.projectId, settings: { createdAt: Date.now(), framework: "container", devCommand: null, installCommand: null, buildCommand: null, outputDirectory: null, rootDirectory: null, directoryListing: false } }));
      }
      const args = [platform, "deploy", "--dir", artifact, "--no-sign-in"];
      if (platform === "vercel") args.push("--environment", m.environment);
      if (platform === "fly" && m.target.flyOrg) args.push("--org", m.target.flyOrg);
      if (fromFile) args.push("--from", fromFile);
      if (!(await progress("submitted", `feltkit ${platform} deploy${platform === "vercel" ? ` --environment ${m.environment}` : ""}`))) return;
      const r = await feltkit(args, platformEnv, STEP_TIMEOUT.deploy);
      log += `$ feltkit ${args.filter((a) => a !== fromFile).join(" ")}\n${r.output}\n`;
      const found = inspector(r.output);
      if (r.timedOut || r.code === null) {
        return settle("unknown", { ...found, failure: { code: "OUTCOME_UNKNOWN", message: `The deployment was cut off after it was submitted; ${platform} may have it. Reconcile before deploying again.` } });
      }
      if (r.code !== 0) return settle("failed", { ...found, failure: failureOf(scrub(r.output, secrets), "UPSTREAM_REJECTED") });
      const url = deployedUrl(platform, r.output, src);
      if (!url) return settle("unknown", { ...found, failure: { code: "OUTCOME_UNKNOWN", message: `FeltKit's ${platform} deploy succeeded but printed no URL; reconcile against ${platform}.` } });
      return settle("ready", { url, ...found });
    } finally {
      if (fromFile) rmSync(fromFile, { force: true });
      rmSync(join(dir, "feltdb"), { recursive: true, force: true });
    }
  }

  /** Ask the platform what became of an unknown outcome (Vercel: `vercel inspect`, the CLI FeltKit itself runs). */
  async function reconcile(item: ComponentWorkItem, report: <T = unknown>(name: string, args: object) => Promise<T>) {
    const id = String((item.input as any).deploymentId);
    const m = await report<Material | null>("deploy:materials", { id });
    if (!m || m.status !== "unknown") return;
    const ref = m.providerDeploymentId ?? m.url ?? m.inspectorUrl;
    if (m.target.platform !== "vercel" || !ref) {
      return report("deploy:settle", { id, status: "unknown", reconciled: true, failure: { code: "OUTCOME_UNKNOWN", message: `Nothing to look up automatically for ${m.target.platform}${ref ? "" : " (no deployment id or URL was recorded)"}. Check the platform's dashboard; the deployment stays unknown.` } });
    }
    const token = await ctx.credential("vercel");
    const cli = process.env.FELTKIT_VERCEL_CLI;
    const [command, argv] = cli ? [cli, ["inspect", ref]] : ["npx", ["--yes", "vercel", "inspect", ref]];
    const r = await run(command, argv, root, { ...baseEnv, ...(token ? { VERCEL_TOKEN: token } : {}) }, STEP_TIMEOUT.inspect);
    const out = scrub(r.output, token ? [token] : []);
    const state = /status\s+●?\s*(Ready|Error|Canceled|Building|Queued|Initializing)/i.exec(out)?.[1]?.toLowerCase();
    const url = /https:\/\/[^\s]+\.vercel\.app/.exec(out)?.[0] ?? m.url ?? undefined;
    if (r.code === 0 && state === "ready" && url) return report("deploy:settle", { id, status: "ready", url, reconciled: true, log: out.slice(-4000) });
    if (r.code === 0 && (state === "error" || state === "canceled")) return report("deploy:settle", { id, status: "failed", reconciled: true, log: out.slice(-4000), failure: { code: "UPSTREAM_REJECTED", message: `Vercel reports the deployment as ${state}.` } });
    return report("deploy:settle", { id, status: "unknown", reconciled: true, log: out.slice(-4000), failure: { code: "OUTCOME_UNKNOWN", message: state ? `Vercel reports it still ${state}; reconcile again later.` : "Vercel did not say; the deployment stays unknown." } });
  }

  async function handle(item: ComponentWorkItem) {
    const report = <T = unknown>(name: string, args: object) => ctx.call<T>(name, args, item.tenantId ? { tenant: item.tenantId } : undefined);
    try {
      if (item.resumed) {
        // The process stopped while this ran. Whether it reached the platform is not known: say so, never redo it.
        await report("deploy:settle", { id: (item.input as any).deploymentId, status: "unknown", failure: { code: "OUTCOME_UNKNOWN", message: "The deployment host restarted while this ran. Reconcile it against the platform before deploying again." } }).catch(() => undefined);
        return ctx.work.finish(item, { outcome: "unknown", error: { message: "interrupted by a restart" } });
      }
      if (item.kind === "deploy") {
        enter(String((item.input as any).deploymentId), item.tenantId);
        // The deployment's work directory (the materialized source, the built artifact and its node_modules: ~100 MB)
        // is scratch: a deploy re-materializes it from FeltDB's verified files, and reconcile reads only the record.
        // Removed once the deployment settles, on every path, so finished deployments never fill the state volume.
        const id = String((item.input as any).deploymentId);
        try { await deploy(item, report); } finally { leave(id); rmSync(join(root, id), { recursive: true, force: true }); }
      }
      else if (item.kind === "reconcile") await reconcile(item, report);
      await ctx.work.finish(item, { outcome: "done" });
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      ctx.log.error(`deployer: ${item.kind} ${item.id}: ${lastError}`);
      await report("deploy:settle", { id: (item.input as any).deploymentId, status: "unknown", failure: { code: "OUTCOME_UNKNOWN", message: `The deployer stopped unexpectedly: ${lastError.slice(0, 500)}` } }).catch(() => undefined);
      await ctx.work.finish(item, { outcome: "unknown", error: { message: lastError } }).catch(() => undefined);
    }
  }

  const inflight = new Set<Promise<unknown>>();
  const loop = (async () => {
    while (!stopped) {
      try {
        for (const item of await ctx.work.claim({ limit: 2, leaseMs: 45 * 60_000 })) {
          const p = handle(item).finally(() => inflight.delete(p));
          inflight.add(p);
        }
      } catch (e) {
        lastError = e instanceof Error ? e.message : String(e);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  })();

  async function health() {
    const have = Object.fromEntries(await Promise.all(["vercel", "cloudflare", "fly", "appboundry", "deploy-feltdb", "feltdb-account"].map(async (id) => [id, Boolean(await ctx.credential(id).catch(() => null))])));
    return {
      state: "ready" as const,
      detail: `${inflight.size} deployment(s) running`,
      checks: {
        vercel: have.vercel ? { state: "ready" as const, detail: "token set (preferred target)" } : { state: "unconfigured" as const, detail: "No vercel credential: `npx feltkit credential set vercel`" },
        feltdb: have["feltdb-account"] ? { state: "ready" as const, detail: "a Managed FeltDB application per deployment (feltdb-account)" } : have["deploy-feltdb"] ? { state: "ready" as const } : { state: "unconfigured" as const, detail: "No deploy-feltdb credential: Vercel and Cloudflare deployments need the deployed app's FeltDB settings" },
        other: { state: "ready" as const, detail: ["cloudflare", "fly", "appboundry"].map((p) => `${p}: ${have[p] ? "set" : "not set"}`).join(", ") + (lastError ? `; last error: ${lastError}` : "") },
      },
    };
  }

  return {
    health,
    async request(_req, res) {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      res.end(JSON.stringify(await health()));
    },
    async close() {
      stopped = true;
      await loop;
      await Promise.allSettled([...inflight]);
    },
  };
});


/**
 * A Managed FeltDB application for one deployment, from the artifact's own contract: `feltdb init-managed` (signs in
 * with the operator's account, creates the application and a minimal runtime key), then `feltdb publish --contract`
 * (the first revision of a new, empty application, promoted). Returns a private .env file with the runtime settings
 * only (never the account or the control key), for `feltkit <platform> deploy --from`.
 */
async function provisionFeltdb(account: string, artifact: string, work: string, deploymentId: string, env: Record<string, string>, secrets: string[]) {
  const pairs = Object.fromEntries(account.split(/[\n;]+|\s+(?=[A-Z][A-Z0-9_]*=)/).map((l) => l.trim()).filter((l) => /^[A-Z][A-Z0-9_]*=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=").trim()]));
  const email = pairs.FELTDB_MANAGED_EMAIL, password = pairs.FELTDB_MANAGED_PASSWORD;
  if (!email || !password) return { ok: false as const, error: "The feltdb-account credential needs FELTDB_MANAGED_EMAIL=… FELTDB_MANAGED_PASSWORD=….", log: "" };
  // The account e-mail is not a secret, but it is the operator's, and deployment logs are shown to the room.
  secrets.push(password, email);
  const contract = join(artifact, "feltdb.contract.json");
  if (!existsSync(contract)) return { ok: false as const, error: "The artifact has no feltdb.contract.json.", log: "" };
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  cpSync(contract, join(work, "feltdb.contract.json"));
  const core = join(process.cwd(), "node_modules", "@feltdb", "core");
  const corePkg = JSON.parse(readFileSync(join(core, "package.json"), "utf8"));
  const cli = join(core, typeof corePkg.bin === "string" ? corePkg.bin : corePkg.bin.feltdb);
  const name = `mp-${deploymentId.slice(-10)}`.toLowerCase();
  let log = "";
  const init = await run(process.execPath, [cli, "init-managed", "--contract", "feltdb.contract.json", "--runtime-scopes", "minimal", "--name", name, "--yes"], work, { ...env, FELTDB_MANAGED_EMAIL: email, FELTDB_MANAGED_PASSWORD: password, FELTDB_MANAGED_MODE: "signin" }, STEP_TIMEOUT.install);
  log += `$ feltdb init-managed --contract feltdb.contract.json --runtime-scopes minimal --name ${name}\n${scrub(init.output, secrets).slice(-1500)}\n`;
  const envLocal = join(work, ".env.local");
  if (!existsSync(envLocal)) return { ok: false as const, error: scrub(init.output, secrets).slice(-1200), log };
  const settings = Object.fromEntries(readFileSync(envLocal, "utf8").split("\n").filter((l) => /^[A-Z][A-Z0-9_]*=/.test(l)).map((l) => [l.split("=")[0], l.split("=").slice(1).join("=")]));
  for (const [k, v] of Object.entries(settings)) if (/TOKEN|KEY/.test(k) && v) secrets.push(v);
  // A new application's first revision: published from the contract and promoted (its authorization boundary is new).
  const publish = await run(process.execPath, [cli, "publish", "--contract", "feltdb.contract.json", "--approve-destructive-changes", "--yes"], work, { ...env, ...settings }, STEP_TIMEOUT.install);
  log += `$ feltdb publish --contract feltdb.contract.json --approve-destructive-changes --yes\n${scrub(publish.output, secrets).slice(-1500)}\n`;
  if (publish.code !== 0) return { ok: false as const, error: scrub(publish.output, secrets).slice(-1200), log };
  const runtime = ["FELTDB_MODE", "FELTDB_URL", "FELTDB_APPLICATION_ID", "FELTDB_NAMESPACE", "FELTDB_ENVIRONMENT", "FELTDB_TOKEN"].filter((k) => settings[k]).map((k) => `${k}=${settings[k]}`);
  const envFile = join(work, "feltdb.env");
  writeFileSync(envFile, `${runtime.join("\n")}\n`, { mode: 0o600 });
  return { ok: true as const, envFile, applicationId: settings.FELTDB_APPLICATION_ID ?? name, log };
}

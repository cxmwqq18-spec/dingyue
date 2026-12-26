#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const postRoute = read("src/app/api/sites/[siteId]/ai/video-prompt-optimizations/route.ts");
const workspaceVideoRoute = read("src/app/api/sites/[siteId]/aivideosugc/prompt-optimizations/route.ts");
const workspaceImageRoute = read("src/app/api/sites/[siteId]/aivideosugc/image-prompt-optimizations/route.ts");
const getRoute = read("src/app/api/sites/[siteId]/ai/video-prompt-optimizations/[jobId]/route.ts");
const asyncJobs = read("src/lib/async-jobs.ts");
const workspace = read("src/components/storefront/customer-video-workspace.tsx");
const client = read("src/lib/video-prompt-optimization-client.ts");
const themeProvider = read("src/lib/video-theme-prompt-provider.ts");
const optimizerWorkspace = read("src/components/aidreamcapes-workspace/workspace.tsx");
const wanVideoOptimizer = read("src/lib/wan30-video-prompt-optimizer.ts");
const staticImageOptimizer = read("src/lib/static-ad-image-prompt-optimizer.ts");

assert.match(postRoute, /requireCustomerMutation/);
assert.match(postRoute, /idempotency-key/);
assert.match(postRoute, /kind:\s*JOB_KIND/);
assert.match(postRoute, /ttlMs:\s*JOB_TTL_MS/);
assert.doesNotMatch(postRoute, /rollingLimit|QUOTA_MAX_JOBS/);
assert.doesNotMatch(workspaceVideoRoute, /rollingLimit|QUOTA_MAX_JOBS/);
assert.doesNotMatch(workspaceImageRoute, /rollingLimit|QUOTA_MAX_JOBS/);
assert.match(workspaceVideoRoute, /createAsyncJob/);
assert.match(workspaceImageRoute, /createAsyncJob/);
assert.doesNotMatch(workspaceVideoRoute, /wan30_prompt_optimization_limit_reached/);
assert.doesNotMatch(workspaceImageRoute, /wan30_prompt_optimization_limit_reached/);
assert.match(postRoute, /siteId,\s*customerId,\s*deletedAt:\s*null/);
assert.match(postRoute, /id:\s*videoThemeId,\s*siteId,\s*status:\s*"active"/);
assert.match(postRoute, /sourceHash:\s*promptHash/);
assert.match(postRoute, /sourceLength:\s*prompt\.length/);
assert.match(postRoute, /requestFingerprint/);
assert.match(postRoute, /idempotency_key_conflict/);
assert.match(postRoute, /getAsyncJobByIdempotency/);
assert.doesNotMatch(postRoute, /ledger|creditCost|submitGenerationJob|createGeneration/i);
assert.match(asyncJobs, /TransactionIsolationLevel\.Serializable/);
assert.match(asyncJobs, /AsyncJobRollingLimitError/);

assert.match(getRoute, /getCurrentCustomerForSite/);
assert.match(getRoute, /metadataSiteId !== siteId/);
assert.match(getRoute, /metadataCustomerId !== current\.customer\.id/);
assert.match(getRoute, /job\.actorId !== current\.customer\.id/);

assert.match(workspace, /VIDEO_PROMPT_PERSONAS\.map/);
assert.match(workspace, /onClick=\{\(\) => setSelectedPromptPersonaId\(persona\.id\)\}/);
assert.match(workspace, /onClick=\{\(\) => void optimizeCurrentVideoPrompt\(\)\}/);
assert.match(workspace, /requestVideoPromptOptimization/);
assert.match(workspace, /window\.localStorage\.setItem/);
assert.match(workspace, /promptOptimizationStorageKey/);
assert.match(workspace, /Improving your description/);
assert.match(workspace, /This window stays open until the update is complete/);
assert.match(client, /pollIntervalMs \?\? 500/);
assert.match(client, /headers\.set\("Idempotency-Key", params\.idempotencyKey\)/);
assert.match(client, /typeof params\.headers === "function"/);
assert.match(client, /postWithNetworkRetry/);
assert.match(workspace, /Apply improved description/);
assert.match(workspace, /Regenerate/);
assert.match(workspace, /Original description/);
assert.match(workspace, /Improved description/);
assert.match(workspace, /undoPromptOptimization/);
assert.match(workspace, /setAppliedPromptOptimization\(null\)/);

assert.match(themeProvider, /generatePlatformText/);
assert.match(optimizerWorkspace, /OPTIMIZER_SINGLE_OUTPUT_COUNT\s*=\s*1/);
assert.match(optimizerWorkspace, /prompt-optimizer-history/);
assert.match(optimizerWorkspace, /Prompt history/);
assert.match(optimizerWorkspace, /OPTIMIZER_HISTORY_MAX_CONVERSATIONS/);
assert.match(optimizerWorkspace, /findOptimizerConversationByPrompt/);
assert.match(optimizerWorkspace, /upsertOptimizerConversation/);
assert.match(optimizerWorkspace, /Previous briefs/);
assert.match(optimizerWorkspace, /New conversation/);
assert.doesNotMatch(optimizerWorkspace, /appendOptimizerHistory/);
assert.match(wanVideoOptimizer, /WAN30_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH = 10000/);
assert.match(staticImageOptimizer, /STATIC_AD_PROMPT_OPTIMIZATION_MAX_PROMPT_LENGTH = 10000/);
assert.match(optimizerWorkspace, /Usually 1 minute; with multiple reference photos, 1–2 minutes\./);
assert.doesNotMatch(optimizerWorkspace, /Usually about a minute/);
assert.doesNotMatch(optimizerWorkspace, /Usually takes about a minute/);
assert.match(optimizerWorkspace, /OPTIMIZER_SLOW_HINT_SECONDS = 120/);
assert.doesNotMatch(optimizerWorkspace, /optimizerOutputCount/);
assert.doesNotMatch(optimizerWorkspace, /Versions per run/);
assert.doesNotMatch(themeProvider, /fetch\(/);

console.log(JSON.stringify({ ok: true, routes: 2, workspaceContract: true, sharedTextAdapter: true }, null, 2));

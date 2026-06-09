import * as store from "../adapters/file-store.adapter.js";

const COLLECTION = "runs";

// run 记录一次需求交付，关联一张需求交付卡
export async function createRun({ run_id, card_id, title }) {
  const now = new Date().toISOString();
  const run = {
    run_id,
    card_id,
    title,
    status: "active",
    created_at: now,
    updated_at: now,
  };
  await store.writeJson(COLLECTION, run_id, run);
  return run;
}

export async function getRun(runId) {
  return store.readJson(COLLECTION, runId);
}

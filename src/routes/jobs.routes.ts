import { Router } from "express";
import { z } from "zod";
import { db } from "../config/db.js";
import { authGuard, type AuthedRequest } from "../middleware/auth.js";
import { lockEscrow, publishContractEvent, releaseEscrow } from "../services/hedera.service.js";

export const jobsRouter = Router();
jobsRouter.use(authGuard);

const createJobSchema = z.object({
  freelancerId: z.number().int().positive(),
  title: z.string().min(3),
  description: z.string().min(10),
  amount: z.number().positive(),
  currency: z.string().default("HBAR"),
  deadline: z.string().optional(),
  milestonesCount: z.number().int().positive().optional()
});

jobsRouter.post("/", async (req: AuthedRequest, res, next) => {
  try {
    if (req.user?.role !== "client") {
      return res.status(403).json({ error: "Only clients can create jobs" });
    }
    const body = createJobSchema.parse(req.body);
    const deadlineValue = body.deadline ? new Date(body.deadline) : null;
    const result = await db.query(
      "INSERT INTO jobs (client_id, freelancer_id, title, description, amount, currency, deadline, milestones_count) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *",
      [req.user.userId, body.freelancerId, body.title, body.description, body.amount, body.currency, deadlineValue, body.milestonesCount ?? null]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    return next(error);
  }
});

jobsRouter.post("/:jobId/fund", async (req: AuthedRequest, res, next) => {
  try {
    const jobId = Number(req.params.jobId);
    const job = await db.query("SELECT * FROM jobs WHERE id = $1 LIMIT 1", [jobId]);
    if (!job.rows.length) return res.status(404).json({ error: "Job not found" });
    const selected = job.rows[0];
    if (req.user?.userId !== selected.client_id) return res.status(403).json({ error: "Forbidden" });
    if (selected.status !== "CREATED") {
      return res.status(409).json({ error: `Only CREATED jobs can be funded. Current status: ${selected.status}` });
    }

    const client = await db.query("SELECT hedera_account_id FROM users WHERE id = $1", [selected.client_id]);
    const protocolVaultId = process.env.HEDERA_OPERATOR_ID!;
    const escrow = await lockEscrow(client.rows[0].hedera_account_id, protocolVaultId, Number(selected.amount));
    await db.query("UPDATE jobs SET status = 'FUNDED', escrow_tx_id = $1, updated_at = NOW() WHERE id = $2", [
      escrow.txId,
      jobId
    ]);
    await publishContractEvent({ type: "JOB_FUNDED", jobId, amount: selected.amount, escrowTxId: escrow.txId });
    return res.json({ ok: true, escrow });
  } catch (error) {
    return next(error);
  }
});

jobsRouter.post("/:jobId/release", async (req: AuthedRequest, res, next) => {
  try {
    const jobId = Number(req.params.jobId);
    const job = await db.query("SELECT * FROM jobs WHERE id = $1 LIMIT 1", [jobId]);
    if (!job.rows.length) return res.status(404).json({ error: "Job not found" });
    const selected = job.rows[0];
    if (req.user?.userId !== selected.client_id) return res.status(403).json({ error: "Forbidden" });
    if (selected.status !== "FUNDED") {
      return res.status(409).json({ error: `Only FUNDED jobs can be released. Current status: ${selected.status}` });
    }

    const freelancer = await db.query("SELECT hedera_account_id FROM users WHERE id = $1", [selected.freelancer_id]);
    const protocolVaultId = process.env.HEDERA_OPERATOR_ID!;
    const release = await releaseEscrow(protocolVaultId, freelancer.rows[0].hedera_account_id, Number(selected.amount));
    await db.query("UPDATE jobs SET status = 'RELEASED', release_tx_id = $1, updated_at = NOW() WHERE id = $2", [
      release.txId,
      jobId
    ]);
    const event = await publishContractEvent({
      type: "JOB_RELEASED",
      jobId,
      amount: selected.amount,
      releaseTxId: release.txId
    });
    await db.query(
      "INSERT INTO reputation_events (freelancer_id, job_id, score_delta, amount, event_hash) VALUES ($1, $2, 1, $3, $4)",
      [selected.freelancer_id, jobId, selected.amount, event.txId ?? "HCS_PENDING"]
    );
    return res.json({ ok: true, release, reputationEvent: event });
  } catch (error) {
    return next(error);
  }
});

jobsRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user?.userId;
    const result = await db.query(
      "SELECT * FROM jobs WHERE client_id = $1 OR freelancer_id = $1 ORDER BY created_at DESC",
      [userId]
    );
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
});

import { Router } from "express";
import { db } from "../config/db.js";
import { redis } from "../config/redis.js";

export const reputationRouter = Router();

reputationRouter.get("/freelancers/list", async (_req, res, next) => {
  try {
    const freelancers = await db.query(
      "SELECT id, name, email, hedera_account_id FROM users WHERE role = 'freelancer' ORDER BY name ASC, id ASC"
    );
    return res.json(freelancers.rows);
  } catch (error) {
    return next(error);
  }
});

reputationRouter.get("/:freelancerId", async (req, res, next) => {
  try {
    const freelancerId = Number(req.params.freelancerId);
    const cacheKey = `reputation:${freelancerId}`;
    const cached = await redis.get(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const reputation = await db.query(
      `SELECT
        COALESCE(SUM(score_delta), 0) AS reputation_score,
        COUNT(*) AS completed_jobs,
        COALESCE(SUM(amount), 0) AS total_earned
       FROM reputation_events
       WHERE freelancer_id = $1`,
      [freelancerId]
    );
    const events = await db.query(
      "SELECT job_id, amount, event_hash, created_at FROM reputation_events WHERE freelancer_id = $1 ORDER BY created_at DESC LIMIT 20",
      [freelancerId]
    );

    const payload = { freelancerId, ...reputation.rows[0], events: events.rows };
    await redis.set(cacheKey, JSON.stringify(payload), "EX", 60);
    return res.json(payload);
  } catch (error) {
    return next(error);
  }
});

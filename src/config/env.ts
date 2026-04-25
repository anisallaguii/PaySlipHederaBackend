import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(8080),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default("7d"),
  HEDERA_NETWORK: z.enum(["testnet", "mainnet"]).default("testnet"),
  HEDERA_OPERATOR_ID: z.string(),
  HEDERA_OPERATOR_KEY: z.string(),
  HEDERA_ESCROW_TOKEN_ID: z.string(),
  HEDERA_HCS_TOPIC_ID: z.string()
}).superRefine((value, ctx) => {
  if (value.NODE_ENV === "production" && (!value.JWT_SECRET || value.JWT_SECRET.length < 10)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "JWT_SECRET is required in production and must be at least 10 characters",
      path: ["JWT_SECRET"]
    });
  }
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  JWT_SECRET: parsed.JWT_SECRET && parsed.JWT_SECRET.length >= 10
    ? parsed.JWT_SECRET
    : "dev_jwt_secret_change_me_12345"
};

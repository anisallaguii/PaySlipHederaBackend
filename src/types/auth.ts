import type { Request } from "express";

export interface JwtPayload {
  userId: number;
  role: "client" | "freelancer";
}

export interface AuthedRequest extends Request {
  user?: JwtPayload;
}

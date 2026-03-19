import jwt from "jsonwebtoken";
import type { AppEnv } from "../types.js";

export interface SessionClaims {
  sub: string;
  install_id: string;
}

export function signSessionToken(
  env: AppEnv,
  claims: SessionClaims
): string {
  return jwt.sign(claims, env.APP_JWT_SECRET, {
    expiresIn: env.APP_SESSION_TTL_SECONDS
  });
}

export function verifySessionToken(
  env: AppEnv,
  token: string
): SessionClaims {
  return jwt.verify(token, env.APP_JWT_SECRET) as SessionClaims;
}

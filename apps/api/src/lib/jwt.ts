import jwt from "jsonwebtoken";
import { config } from "./config";

export type TokenKind = "user" | "eval";

export interface AuthTokenPayload {
  sub: string; // user id
  kind: TokenKind;
  email: string;
  isEvalUser: boolean;
}

export function signUserToken(payload: AuthTokenPayload): string {
  const secret = payload.kind === "eval" ? config.evalTokenSecret : config.jwtSecret;
  const expiresIn =
    payload.kind === "eval" ? config.evalTokenExpiresIn : config.jwtExpiresIn;
  return jwt.sign(payload, secret, { expiresIn });
}

export function verifyUserToken(token: string, kind: TokenKind): AuthTokenPayload {
  const secret = kind === "eval" ? config.evalTokenSecret : config.jwtSecret;
  const decoded = jwt.verify(token, secret) as AuthTokenPayload;
  if (decoded.kind !== kind) {
    throw new Error(`Token kind mismatch: expected "${kind}", got "${decoded.kind}"`);
  }
  return decoded;
}

/**
 * Tries the normal JWT secret first, then the eval secret. Used by middleware that must
 * accept either a regular user session token or an eval token on the same routes (the
 * Commerce API and MCP server are intentionally shared infrastructure for both).
 */
export function verifyAnyToken(token: string): AuthTokenPayload {
  try {
    return verifyUserToken(token, "user");
  } catch {
    return verifyUserToken(token, "eval");
  }
}

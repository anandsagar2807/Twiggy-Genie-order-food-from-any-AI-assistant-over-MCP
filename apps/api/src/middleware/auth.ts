import { Request, Response, NextFunction } from "express";
import { verifyAnyToken, AuthTokenPayload } from "../lib/jwt";

export interface AuthedRequest extends Request {
  auth?: AuthTokenPayload;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "MISSING_TOKEN", message: "Authorization: Bearer <token> header required" });
  }
  const token = header.slice("Bearer ".length);
  try {
    req.auth = verifyAnyToken(token);
    next();
  } catch (err) {
    return res.status(401).json({ error: "INVALID_TOKEN", message: (err as Error).message });
  }
}

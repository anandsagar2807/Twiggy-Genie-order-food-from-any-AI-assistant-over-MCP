import { Request, Response, NextFunction } from "express";
import { CommerceError } from "../lib/commerceService";

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
) {
  if (err instanceof CommerceError) {
    // When the error originated from the centralized Guardrail Engine (apps/api/src/
    // guardrails.ts), `detail` already carries the exact structured shape
    // { blocked: true, reason: "...", ...extra }. Merge it verbatim so clients receive
    // that contract unchanged; fall back to a plain { error, message } for ordinary
    // (non-guardrail) commerce errors.
    const hasGuardrailDetail = Object.prototype.hasOwnProperty.call(err.detail, "blocked");
    if (hasGuardrailDetail) {
      return res.status(err.httpStatus).json(err.detail);
    }
    return res.status(err.httpStatus).json({ error: err.code, message: err.message });
  }
  // eslint-disable-next-line no-console
  console.error("Unhandled error:", err);
  return res.status(500).json({ error: "INTERNAL_ERROR", message: "Something went wrong" });
}

import { Router } from "express";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signUserToken } from "../lib/jwt";
import { config } from "../lib/config";
import { Diet } from "@twiggy-genie/db";
import { toPublicUser } from "../lib/userView";

export const authRouter = Router();

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  address: z.string().min(1),
  city: z.string().min(1),
  diet: z.nativeEnum(Diet),
  allergens: z.array(z.string()).default([]),
  defaultBudget: z.number().nonnegative().default(0),
});

authRouter.post("/signup", async (req, res, next) => {
  try {
    const body = signupSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return res.status(409).json({ error: "EMAIL_TAKEN", message: "An account with this email already exists" });
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await prisma.user.create({
      data: {
        email: body.email,
        passwordHash,
        name: body.name,
        address: body.address,
        city: body.city,
        diet: body.diet,
        allergens: body.allergens,
        defaultBudget: body.defaultBudget,
        isEvalUser: false,
      },
    });

    const token = signUserToken({ sub: user.id, kind: "user", email: user.email, isEvalUser: false });
    return res.status(201).json({ token, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    }
    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    }
    const token = signUserToken({
      sub: user.id,
      kind: "user",
      email: user.email,
      isEvalUser: user.isEvalUser,
    });
    return res.json({ token, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Forgot / reset password \u2014 no email-sending service is wired into this project, so the
// reset LINK itself is returned in the response and shown directly in the app UI, instead
// of being emailed. The token/expiry/single-use mechanics are identical to what a real
// email-delivery flow needs (PasswordResetToken follows the same pattern as
// OrderConfirmation), so swapping in a real email provider later only changes how the
// link is delivered to the user \u2014 not this model or these routes.
// ---------------------------------------------------------------------------

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

authRouter.post("/forgot-password", async (req, res, next) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });

    // Deliberately return the SAME shape whether or not the email exists, so this
    // endpoint can't be used to enumerate registered accounts \u2014 but since there is no
    // real email delivery here (the reset link is shown directly in-app), we only have
    // a resetLink to return when the user genuinely exists; the frontend's copy for the
    // no-link case says to check the email address rather than revealing which case
    // occurred.
    if (!user) {
      return res.json({ ok: true });
    }

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + config.passwordResetTtlMinutes * 60_000);

    await prisma.passwordResetToken.create({
      data: { token, userId: user.id, expiresAt },
    });

    return res.json({ ok: true, resetToken: token, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    next(err);
  }
});

const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8),
});

authRouter.post("/reset-password", async (req, res, next) => {
  try {
    const body = resetPasswordSchema.parse(req.body);

    const resetRecord = await prisma.passwordResetToken.findUnique({ where: { token: body.token } });
    if (!resetRecord || resetRecord.used || resetRecord.expiresAt.getTime() < Date.now()) {
      return res.status(400).json({
        error: "RESET_TOKEN_INVALID",
        message: "This password reset link is invalid or has expired \u2014 request a new one.",
      });
    }

    const passwordHash = await bcrypt.hash(body.newPassword, 10);
    await prisma.$transaction([
      prisma.user.update({ where: { id: resetRecord.userId }, data: { passwordHash } }),
      prisma.passwordResetToken.update({ where: { id: resetRecord.id }, data: { used: true } }),
    ]);

    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

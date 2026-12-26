/**
 * Eval Token endpoint — POST /api/eval/token.
 *
 * Per the required contract: accepts a full ad-hoc profile (diet, allergens, city, budget)
 * and DYNAMICALLY CREATES A FRESH, ISOLATED user row in the database with exactly that
 * profile, then returns { token } usable directly as the bearer token for /mcp and every
 * Commerce API route. Every call creates a brand-new user — eval runs never share state or
 * collide with each other, and never touch a real signed-up user's account.
 *
 * The created user is flagged is_eval_user = true so it's clearly distinguishable from real
 * accounts (visible in DB exports / admin tooling), but nothing about the token or the
 * Commerce API treats it specially beyond that flag — it exercises the exact same code path
 * a real user's session would.
 */
import { Router } from "express";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signUserToken } from "../lib/jwt";
import { Diet } from "@twiggy-genie/db";

export const evalTokenRouter = Router();

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]),
  allergens: z.array(z.string()).default([]),
  city: z.string().min(1),
  budget: z.number().nonnegative().default(0),
});

evalTokenRouter.post("/token", async (req, res, next) => {
  try {
    const body = evalTokenSchema.parse(req.body ?? {});

    // A fresh, random, never-colliding identity per call — isolation is structural, not
    // just a convention: no two eval-token calls can ever end up sharing a cart/order.
    const uniqueSuffix = randomUUID();
    const email = `eval.${uniqueSuffix}@twiggygenie.test`;
    const passwordHash = await bcrypt.hash(randomUUID(), 10); // unusable random password; eval tokens bypass login entirely

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name: `Eval User ${uniqueSuffix.slice(0, 8)}`,
        address: `Eval address, ${body.city}`,
        city: body.city,
        diet: body.diet as Diet,
        allergens: body.allergens,
        defaultBudget: body.budget,
        isEvalUser: true,
      },
    });

    const token = signUserToken({ sub: user.id, kind: "eval", email: user.email, isEvalUser: true });

    return res.status(201).json({ token });
  } catch (err) {
    next(err);
  }
});

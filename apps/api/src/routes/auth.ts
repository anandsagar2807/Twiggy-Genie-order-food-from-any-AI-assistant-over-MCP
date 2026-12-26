import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { signUserToken } from "../lib/jwt";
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

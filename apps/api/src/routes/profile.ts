/**
 * Profile endpoints — GET/PUT /api/profile.
 *
 * Strictly scoped to the authenticated user's own row (req.auth.sub from the bearer token),
 * never a client-supplied id — there is no way to read or modify another user's profile
 * through this router. Covers address, city, diet, allergens, and default_budget, per spec.
 */
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { Diet } from "@twiggy-genie/db";
import { toPublicUser } from "../lib/userView";

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.sub } });
    if (!user) return res.status(404).json({ error: "USER_NOT_FOUND", message: "User not found" });
    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});

const updateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  address: z.string().min(1).optional(),
  city: z.string().min(1).optional(),
  diet: z.nativeEnum(Diet).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().nonnegative().optional(),
});

profileRouter.put("/", async (req: AuthedRequest, res, next) => {
  try {
    const body = updateProfileSchema.parse(req.body);
    const user = await prisma.user.update({
      where: { id: req.auth!.sub },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.city !== undefined ? { city: body.city } : {}),
        ...(body.diet !== undefined ? { diet: body.diet } : {}),
        ...(body.allergens !== undefined ? { allergens: body.allergens } : {}),
        ...(body.defaultBudget !== undefined ? { defaultBudget: body.defaultBudget } : {}),
      },
    });
    return res.json({ user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
});

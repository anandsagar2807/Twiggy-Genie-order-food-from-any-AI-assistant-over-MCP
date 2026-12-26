/** Shared, non-sensitive view of a User row returned by auth/profile endpoints. Never
 * includes passwordHash. */
export function toPublicUser(user: {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  diet: string;
  allergens: string[];
  defaultBudget: unknown;
  isEvalUser: boolean;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    address: user.address,
    city: user.city,
    diet: user.diet,
    allergens: user.allergens,
    defaultBudget: Number(user.defaultBudget),
    isEvalUser: user.isEvalUser,
  };
}

import { z } from 'zod';
import { CITIES, createTestUser } from '../../../../lib/auth';

const Profile = z.object({
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']),
  allergens: z.array(z.string().toLowerCase()).default([]),
  city: z.string().refine(c => c in CITIES, 'unknown city'),
  budget: z.number().int().positive().default(500),
});

export async function POST(req: Request) {
  const p = Profile.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues }, { status: 400 });
  return Response.json({ token: await createTestUser(p.data) });
}

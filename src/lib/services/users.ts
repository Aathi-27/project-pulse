import bcrypt from 'bcryptjs';
import { prisma } from '../db';
import { ApiError } from '../auth';
import { registerSchema, loginSchema } from '../validation';

export async function registerUser(input: unknown) {
  const data = registerSchema.parse(input);
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) throw new ApiError(409, 'An account with this email already exists.');
  const passwordHash = await bcrypt.hash(data.password, 10);
  return prisma.user.create({ data: { name: data.name, email: data.email, passwordHash } });
}

/** A real bcrypt hash of a value nobody uses, spent when the account does not
 *  exist so both failure paths cost the same wall-clock time. */
const ABSENT_ACCOUNT_HASH = '$2b$10$t1XzJdB6/.HvW9BU/uSPdejduRdoa6aBo.fK/g9ap9vE.wj6e54uK';

export async function verifyLogin(input: unknown) {
  const data = loginSchema.parse(input);
  const user = await prisma.user.findUnique({ where: { email: data.email } });
  // Same error for unknown email and wrong password: do not leak which failed.
  // Returning early for an unknown email leaked the same fact by timing, because
  // bcrypt is deliberately slow: a registered address took ~80ms to reject and an
  // unregistered one ~1ms. Always compare, against a dummy hash when there is no
  // account, so both answers cost the same.
  const hash = user?.passwordHash ?? ABSENT_ACCOUNT_HASH;
  const passwordMatches = await bcrypt.compare(data.password, hash);
  if (!user || !passwordMatches) throw new ApiError(401, 'Invalid email or password.');
  return user;
}

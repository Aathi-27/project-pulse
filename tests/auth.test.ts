import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { registerUser, verifyLogin } from '@/lib/services/users';
import { resetDb } from './helpers';

describe('authentication', () => {
  beforeEach(resetDb);

  it('registers with a bcrypt-hashed password, never plaintext', async () => {
    const user = await registerUser({ name: 'Alice', email: 'alice@example.com', password: 'password123' });
    expect(user.passwordHash).not.toContain('password123');
    expect(await bcrypt.compare('password123', user.passwordHash)).toBe(true);
  });

  it('rejects a duplicate email', async () => {
    await registerUser({ name: 'Alice', email: 'alice@example.com', password: 'password123' });
    await expect(registerUser({ name: 'Alice 2', email: 'alice@example.com', password: 'password123' }))
      .rejects.toMatchObject({ status: 409 });
  });

  it('rejects a password longer than bcrypt can tell apart', async () => {
    // bcrypt ignores everything past 72 bytes, so two long passwords sharing a
    // prefix used to authenticate each other. Registration must refuse them.
    const tooLong = `${'a'.repeat(72)}ONE`;
    await expect(registerUser({ name: 'A', email: 'a@example.com', password: tooLong }))
      .rejects.toThrow(/72 bytes/);

    // Bytes, not characters: 25 emoji is 25 characters but 100 bytes.
    await expect(registerUser({ name: 'B', email: 'b@example.com', password: '\u{1F600}'.repeat(25) }))
      .rejects.toThrow(/72 bytes/);

    // Exactly 72 bytes is still accepted.
    const user = await registerUser({ name: 'C', email: 'c@example.com', password: 'a'.repeat(72) });
    expect(user.email).toBe('c@example.com');
  });

  it('rejects a short password at validation', async () => {
    await expect(registerUser({ name: 'A', email: 'a@example.com', password: 'short' })).rejects.toThrow();
  });

  it('logs in with correct credentials and rejects wrong ones with the same error', async () => {
    await registerUser({ name: 'Alice', email: 'alice@example.com', password: 'password123' });
    const ok = await verifyLogin({ email: 'alice@example.com', password: 'password123' });
    expect(ok.email).toBe('alice@example.com');
    await expect(verifyLogin({ email: 'alice@example.com', password: 'wrong-pass' }))
      .rejects.toMatchObject({ status: 401, message: 'Invalid email or password.' });
    await expect(verifyLogin({ email: 'ghost@example.com', password: 'password123' }))
      .rejects.toMatchObject({ status: 401, message: 'Invalid email or password.' });
  });

  it('spends the same password-hashing work when the email is unknown', async () => {
    await registerUser({ name: 'Alice', email: 'alice@example.com', password: 'password123' });

    const startKnown = performance.now();
    await expect(verifyLogin({ email: 'alice@example.com', password: 'wrong-pass' }))
      .rejects.toMatchObject({ status: 401 });
    const knownMs = performance.now() - startKnown;

    const startUnknown = performance.now();
    await expect(verifyLogin({ email: 'ghost@example.com', password: 'password123' }))
      .rejects.toMatchObject({ status: 401 });
    const unknownMs = performance.now() - startUnknown;

    // A bcrypt comparison at cost 10 never finishes in under 20ms, so an early
    // return for an unregistered address shows up as a near-zero duration here.
    // The upper bound is loose: it only has to hold on a slow CI machine.
    expect(unknownMs).toBeGreaterThan(20);
    expect(unknownMs).toBeLessThan(knownMs * 4 + 200);
  });
});

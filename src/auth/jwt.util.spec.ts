import { hashPassword, signJwt, verifyJwt, verifyPassword } from './jwt.util.js';

describe('jwt.util', () => {
  it('hashes and verifies passwords with scrypt', () => {
    const hash = hashPassword('rahasia123');
    expect(hash).toContain(':');
    expect(verifyPassword('rahasia123', hash)).toBe(true);
    expect(verifyPassword('salah', hash)).toBe(false);
  });

  it('signs and verifies HS256 JWT tokens', () => {
    const token = signJwt({
      sub: 'user-1',
      email: 'genta@gemilang.app',
      name: 'Genta',
      role: 'Project Manager',
    });
    const payload = verifyJwt(token);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe('user-1');
    expect(payload?.email).toBe('genta@gemilang.app');
  });

  it('rejects tampered or expired JWT tokens', () => {
    const token = signJwt(
      { sub: 'u', email: 'a@b.com', name: 'A', role: 'Member' },
      -10,
    );
    expect(verifyJwt(token)).toBeNull();
    expect(verifyJwt('invalid.token.value')).toBeNull();
  });
});

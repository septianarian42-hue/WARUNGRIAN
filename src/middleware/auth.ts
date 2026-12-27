import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string;
  role: string;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: DbUser;
}

const DEFAULT_ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] || 'dika26119@gmail.com').toLowerCase();

export async function upsertUserFromToken(token: DecodedIdToken): Promise<DbUser> {
  const email = (token.email ?? '').toLowerCase();
  const displayName =
    typeof token.name === 'string' && token.name.trim()
      ? token.name.trim()
      : email.split('@')[0] || 'Pelanggan';
  const isInitialAdmin = email !== '' && email === DEFAULT_ADMIN_EMAIL;

  try {
    const existing = await db.select().from(users).where(eq(users.uid, token.uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const nextRole = isInitialAdmin ? 'admin' : current.role;
      const [updated] = await db
        .update(users)
        .set({
          email: email || current.email,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, token.uid))
        .returning();
      return {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        name: updated.name,
        phone: updated.phone,
        role: updated.role,
      };
    }

    const [created] = await db
      .insert(users)
      .values({
        uid: token.uid,
        email,
        name: displayName,
        role: isInitialAdmin ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      id: created.id,
      uid: created.uid,
      email: created.email,
      name: created.name,
      phone: created.phone,
      role: created.role,
    };
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Gagal memverifikasi profil pengguna.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi tidak valid.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.dbUser = await upsertUserFromToken(decoded);
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Sesi masuk tidak valid atau telah berakhir.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.dbUser || req.dbUser.role !== 'admin') {
      res.status(403).json({ error: 'Akses ditolak. Hanya penjaga warung / admin yang diizinkan.' });
      return;
    }
    next();
  });
};

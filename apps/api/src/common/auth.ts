import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { getEnv } from '../config/env';
import { prisma } from './db';
import { ForbiddenError, UnauthorizedError } from './errors';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  tokenVersion: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      authViaCookie?: boolean;
    }
  }
}

export const SESSION_COOKIE_NAME = 'mos_session';
export const CSRF_COOKIE_NAME = 'mos_csrf';

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function signSessionToken(user: AuthUser): string {
  const env = getEnv();
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tv: user.tokenVersion
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export function verifySessionToken(token: string): AuthUser {
  const env = getEnv();
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as {
      sub: string;
      email: string;
      fullName: string;
      role: UserRole;
      tv?: number;
    };
    return {
      id: decoded.sub,
      email: decoded.email,
      fullName: decoded.fullName,
      role: decoded.role,
      tokenVersion: decoded.tv ?? 0
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired session token');
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;

  const token = bearerToken || cookieToken;
  if (!token) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  try {
    const claimed = verifySessionToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: claimed.id },
      select: { id: true, email: true, fullName: true, role: true, isActive: true, tokenVersion: true }
    });

    if (!dbUser || !dbUser.isActive || dbUser.tokenVersion !== claimed.tokenVersion) {
      next(new UnauthorizedError('Session has been invalidated or user is inactive'));
      return;
    }

    req.user = {
      id: dbUser.id,
      email: dbUser.email,
      fullName: dbUser.fullName,
      role: dbUser.role,
      tokenVersion: dbUser.tokenVersion
    };
    req.authViaCookie = !bearerToken && Boolean(cookieToken);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Enforces double-submit CSRF verification on state-changing requests authenticated via cookies.
 * Bearer-token API clients are exempt because browsers do not attach Authorization headers automatically.
 */
export function requireCsrfForCookies(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    next();
    return;
  }

  if (req.cookies?.[SESSION_COOKIE_NAME]) {
    const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
    const csrfHeader = req.headers['x-csrf-token'];
    if (!csrfCookie || typeof csrfHeader !== 'string' || csrfCookie !== csrfHeader) {
      next(new ForbiddenError('Invalid or missing CSRF token'));
      return;
    }
  }

  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Role ${req.user.role} is not permitted for this action`));
      return;
    }
    next();
  };
}

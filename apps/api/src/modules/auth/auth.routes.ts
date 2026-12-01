import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../common/db';
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  requireAuth,
  requireRole,
  SESSION_COOKIE_NAME,
  signSessionToken
} from '../../common/auth';
import { NotFoundError, UnauthorizedError, ValidationError } from '../../common/errors';
import { generateTotpSecret, verifyTotpCode } from '../../common/totp';
import { getEnv } from '../../config/env';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

const mfaVerifySchema = z.object({
  mfaChallengeToken: z.string().min(1),
  code: z.string().regex(/^\d{6}$/)
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10, 'New password must be at least 10 characters')
});

const adminResetPasswordSchema = z.object({
  newPassword: z.string().min(10, 'New password must be at least 10 characters')
});

export const authRouter = Router();

function issueSessionCookies(
  res: import('express').Response,
  user: { id: string; email: string; fullName: string; role: UserRole; tokenVersion: number }
) {
  const env = getEnv();
  const token = signSessionToken(user);
  const csrfToken = generateCsrfToken();

  const sameSiteMode = env.COOKIE_SECURE ? ('none' as const) : ('lax' as const);

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: sameSiteMode,
    secure: env.COOKIE_SECURE,
    maxAge: 8 * 60 * 60 * 1000
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: sameSiteMode,
    secure: env.COOKIE_SECURE,
    maxAge: 8 * 60 * 60 * 1000
  });

  return { token, csrfToken };
}

authRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid login payload', parsed.error.flatten());
    }

    const user = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase().trim() }
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const validPassword = await bcrypt.compare(parsed.data.password, user.passwordHash);
    if (!validPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.mfaEnabled && user.mfaSecret) {
      const env = getEnv();
      const mfaChallengeToken = jwt.sign(
        { sub: user.id, purpose: 'MFA_CHALLENGE', tv: user.tokenVersion },
        env.JWT_SECRET,
        { expiresIn: '5m' }
      );
      res.json({ mfaRequired: true, mfaChallengeToken });
      return;
    }

    const authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion
    };

    const { token, csrfToken } = issueSessionCookies(res, authUser);
    res.json({ user: authUser, token, csrfToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/verify', async (req, res, next) => {
  try {
    const parsed = mfaVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid MFA verification payload', parsed.error.flatten());
    }

    const env = getEnv();
    let decoded: { sub: string; purpose?: string; tv?: number };
    try {
      decoded = jwt.verify(parsed.data.mfaChallengeToken, env.JWT_SECRET) as {
        sub: string;
        purpose?: string;
        tv?: number;
      };
    } catch {
      throw new UnauthorizedError('Invalid or expired MFA challenge');
    }

    if (decoded.purpose !== 'MFA_CHALLENGE') {
      throw new UnauthorizedError('Invalid MFA challenge purpose');
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
    if (!user || !user.isActive || !user.mfaEnabled || !user.mfaSecret) {
      throw new UnauthorizedError('MFA is not configured for this account');
    }

    if (!verifyTotpCode(user.mfaSecret, parsed.data.code)) {
      throw new UnauthorizedError('Invalid MFA verification code');
    }

    const authUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion
    };
    const { token, csrfToken } = issueSessionCookies(res, authUser);
    res.json({ user: authUser, token, csrfToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/setup', requireAuth, requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const secret = generateTotpSecret();
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { mfaSecret: secret, mfaEnabled: false }
    });
    const otpauthUrl = `otpauth://totp/MOS%20Tracker:${encodeURIComponent(req.user!.email)}?secret=${secret}&issuer=MOS%20Tracker`;
    res.json({ secret, otpauthUrl });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/mfa/enable', requireAuth, requireRole(UserRole.ADMIN), async (req, res, next) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user?.mfaSecret) {
      throw new ValidationError('Run /auth/mfa/setup first');
    }
    if (!verifyTotpCode(user.mfaSecret, code)) {
      throw new ValidationError('Invalid TOTP code');
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true }
    });
    res.json({ mfaEnabled: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { tokenVersion: { increment: 1 } }
    });
    res.clearCookie(SESSION_COOKIE_NAME);
    res.clearCookie(CSRF_COOKIE_NAME);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError('Invalid password change payload', parsed.error.flatten());
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new NotFoundError('User not found');

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Current password is incorrect');
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, tokenVersion: { increment: 1 } }
    });

    res.clearCookie(SESSION_COOKIE_NAME);
    res.clearCookie(CSRF_COOKIE_NAME);
    res.json({ ok: true, message: 'Password updated. Please sign in again.' });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/users/:id/reset-password',
  requireAuth,
  requireRole(UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const parsed = adminResetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError('Invalid password reset payload', parsed.error.flatten());
      }
      const target = await prisma.user.findUnique({ where: { id: String(req.params.id) } });
      if (!target) throw new NotFoundError('Target user not found');

      const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
      await prisma.user.update({
        where: { id: target.id },
        data: { passwordHash: newHash, tokenVersion: { increment: 1 } }
      });

      res.json({ ok: true, userId: target.id });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

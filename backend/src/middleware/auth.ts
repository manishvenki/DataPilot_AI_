import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env.js';
import { User, IUser } from '../models/User.js';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    name: string;
    role: string;
    preferredLanguage: string;
  };
}

let cachedDefaultUser: IUser | null = null;

export async function ensureDefaultWorkspaceUser(): Promise<IUser> {
  if (cachedDefaultUser) {
    const stillExists = await User.findById(cachedDefaultUser._id);
    if (stillExists) return stillExists;
  }
  const defaultEmail = 'analyst@maya-datapilot.enterprise';
  let user = await User.findOne({ email: defaultEmail });
  if (!user) {
    const passwordHash = await bcrypt.hash('MayaEnterprise#2026', 10);
    user = await User.create({
      name: 'Enterprise Analyst',
      email: defaultEmail,
      passwordHash,
      role: 'admin',
      preferredLanguage: 'en',
      organization: 'MAYA Enterprise Analytics',
    });
  }
  cachedDefaultUser = user;
  return user;
}

export function signAuthToken(user: IUser): string {
  const { JWT_SECRET, JWT_EXPIRES_IN } = getEnv();
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const { JWT_SECRET } = getEnv();
      const decoded = jwt.verify(token, JWT_SECRET) as { sub: string };
      const user = await User.findById(decoded.sub);
      if (!user) {
        res.status(401).json({ error: 'Authentication session is no longer valid.' });
        return;
      }
      req.user = {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
      };
      next();
      return;
    }

    res.status(401).json({ error: 'Authentication required. Please sign in.' });
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this operation.' });
      return;
    }
    next();
  };
}

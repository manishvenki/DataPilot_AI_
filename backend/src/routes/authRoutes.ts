import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { authenticate, AuthRequest, ensureDefaultWorkspaceUser, signAuthToken } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  organization: z.string().max(120).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/session', async (req, res, next) => {
  try {
    const user = await ensureDefaultWorkspaceUser();
    const token = signAuthToken(user);
    res.json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await User.findOne({ email: body.email.toLowerCase() });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const user = await User.create({
      name: body.name,
      email: body.email.toLowerCase(),
      passwordHash,
      role: 'analyst',
      organization: body.organization || 'MAYA Enterprise',
    });
    const token = signAuthToken(user);
    await AuditLog.create({
      ownerId: user._id,
      action: 'user_registered',
      resourceType: 'user',
      resourceId: String(user._id),
      details: { email: user.email },
      ipAddress: req.ip,
    });
    res.status(201).json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await User.findOne({ email: body.email.toLowerCase() });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signAuthToken(user);
    res.json({
      token,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.user!.id).select('-passwordHash');
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
        organization: user.organization,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', authenticate, async (req: AuthRequest, res, next) => {
  try {
    const schema = z.object({
      preferredLanguage: z.string().min(2).max(10).optional(),
      name: z.string().min(2).max(80).optional(),
      organization: z.string().max(120).optional(),
    });
    const body = schema.parse(req.body);
    const updated = await User.findByIdAndUpdate(req.user!.id, body, { new: true }).select('-passwordHash');
    res.json({
      user: updated
        ? {
            id: String(updated._id),
            name: updated.name,
            email: updated.email,
            role: updated.role,
            preferredLanguage: updated.preferredLanguage,
            organization: updated.organization,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
});

export default router;

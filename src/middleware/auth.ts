import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyDemoToken } from '../lib/demo-auth.ts';

export interface VerifiedSessionUser {
  uid: string;
  email: string;
  name: string;
  avatarUrl?: string;
  isDemo: boolean;
}

export interface AuthRequest extends Request {
  authUser?: VerifiedSessionUser;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  // Check signed Demo Traveler session token first
  if (token.startsWith('demo.')) {
    const payload = verifyDemoToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Demo session expired. Please sign in again.' });
      return;
    }
    req.authUser = {
      uid: payload.uid,
      email: payload.email,
      name: payload.name,
      isDemo: true,
    };
    next();
    return;
  }

  // Verify real Firebase Auth ID token via Google public certs
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email ?? 'traveler@corridorai.local',
      name: decoded.name ?? (decoded.email ? decoded.email.split('@')[0] : 'Traveler'),
      avatarUrl: decoded.picture,
      isDemo: false,
    };
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Session verification failed. Please sign in again.' });
  }
};

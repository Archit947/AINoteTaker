// ============================================
// Auth Middleware (Placeholder for Supabase Auth)
// ============================================

import { Request, Response, NextFunction } from 'express';

/**
 * Optional auth middleware — validates Supabase JWT token
 * For now, this is a pass-through. Enable by uncommenting the validation logic.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  // For development, allow all requests
  // In production, validate the Supabase JWT token from Authorization header

  /*
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    res.status(401).json({ error: 'Authorization header required' });
    return;
  }

  try {
    // Validate token with Supabase
    // const { data: user, error } = await supabase.auth.getUser(token);
    // if (error) throw error;
    // (req as any).user = user;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
  */

  next();
}

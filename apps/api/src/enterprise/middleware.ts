// ============================================
// AutoGuard AI - RBAC Middleware
// ============================================

import express from 'express';
import type { User, PermissionResource, PermissionAction } from './types.js';
import * as storage from './enterprise-storage.js';
import { validateToken } from './auth.js';

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: User;
      session?: { id: string; userId: string; token: string };
      tenant?: { id: string; name: string };
    }
  }
}

// ============================================
// Authentication Middleware
// ============================================

/**
 * Middleware to authenticate requests using Bearer token or API key
 */
export function authenticate(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  // Try Bearer token first
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const result = validateToken(token);
    
    if (result) {
      req.user = result.user;
      req.session = result.session;
      
      // Get tenant
      const tenant = storage.getTenantById(result.user.tenantId);
      if (tenant) {
        req.tenant = { id: tenant.id, name: tenant.name };
      }
      
      return next();
    }
  }

  // Try API key
  const apiKeyHeader = req.headers['x-api-key'] as string;
  if (apiKeyHeader) {
    const apiKey = storage.validateApiKey(apiKeyHeader);
    
    if (apiKey) {
      const user = storage.getUserById(apiKey.userId);
      if (user && user.status === 'active') {
        req.user = user;
        
        const tenant = storage.getTenantById(apiKey.tenantId);
        if (tenant) {
          req.tenant = { id: tenant.id, name: tenant.name };
        }
        
        return next();
      }
    }
  }

  res.status(401).json({
    success: false,
    error: 'Authentication required',
  });
}

/**
 * Optional authentication - doesn't fail if no auth provided
 */
export function optionalAuth(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const result = validateToken(token);
    
    if (result) {
      req.user = result.user;
      req.session = result.session;
      
      const tenant = storage.getTenantById(result.user.tenantId);
      if (tenant) {
        req.tenant = { id: tenant.id, name: tenant.name };
      }
    }
  }

  const apiKeyHeader = req.headers['x-api-key'] as string;
  if (apiKeyHeader && !req.user) {
    const apiKey = storage.validateApiKey(apiKeyHeader);
    
    if (apiKey) {
      const user = storage.getUserById(apiKey.userId);
      if (user && user.status === 'active') {
        req.user = user;
        
        const tenant = storage.getTenantById(apiKey.tenantId);
        if (tenant) {
          req.tenant = { id: tenant.id, name: tenant.name };
        }
      }
    }
  }

  next();
}

// ============================================
// Authorization Middleware
// ============================================

/**
 * Check if user has required permission
 */
export function requirePermission(
  resource: PermissionResource,
  action: PermissionAction
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    // Get user's role
    const role = storage.getRoleByName(req.user.tenantId, req.user.role);
    if (!role) {
      res.status(403).json({
        success: false,
        error: 'Role not found',
      });
      return;
    }

    // Check permission
    if (!storage.hasPermission(role, resource, action)) {
      res.status(403).json({
        success: false,
        error: `Permission denied: ${action} on ${resource}`,
      });
      return;
    }

    next();
  };
}

/**
 * Check if user has any of the specified permissions
 */
export function requireAnyPermission(
  permissions: Array<{ resource: PermissionResource; action: PermissionAction }>
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const role = storage.getRoleByName(req.user.tenantId, req.user.role);
    if (!role) {
      res.status(403).json({
        success: false,
        error: 'Role not found',
      });
      return;
    }

    const hasAny = permissions.some(p =>
      storage.hasPermission(role, p.resource, p.action)
    );

    if (!hasAny) {
      res.status(403).json({
        success: false,
        error: 'Permission denied',
      });
      return;
    }

    next();
  };
}

/**
 * Require admin role
 */
export function requireAdmin(): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    if (req.user.role !== 'admin') {
      res.status(403).json({
        success: false,
        error: 'Admin access required',
      });
      return;
    }

    next();
  };
}

/**
 * Require specific role(s)
 */
export function requireRole(...roles: User['role'][]): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: 'Insufficient role',
      });
      return;
    }

    next();
  };
}

// ============================================
// Tenant Isolation Middleware
// ============================================

/**
 * Ensure user can only access resources in their tenant
 */
export function tenantIsolation(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  // Add tenant filter to request for use in route handlers
  (req as any).tenantFilter = {
    tenantId: req.user.tenantId,
  };

  next();
}

/**
 * Validate resource belongs to user's tenant
 */
export function validateTenantResource(
  getResourceTenantId: (req: express.Request) => string | undefined
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const resourceTenantId = getResourceTenantId(req);
    if (resourceTenantId && resourceTenantId !== req.user.tenantId) {
      res.status(403).json({
        success: false,
        error: 'Resource not found',
      });
      return;
    }

    next();
  };
}

// ============================================
// Rate Limiting Middleware
// ============================================

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const rateLimitStore: Map<string, RateLimitEntry> = new Map();

/**
 * Rate limiting by API key
 */
export function rateLimitByApiKey(
  windowMs: number = 60000,
  _maxRequests: number = 100
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const apiKeyHeader = req.headers['x-api-key'] as string;
    
    if (!apiKeyHeader) {
      return next();
    }

    const apiKey = storage.validateApiKey(apiKeyHeader);
    if (!apiKey) {
      return next();
    }

    const key = `rate:${apiKey.id}`;
    const now = Date.now();
    const entry = rateLimitStore.get(key);

    if (entry && now < entry.resetTime) {
      if (entry.count >= apiKey.rateLimit) {
        res.status(429).json({
          success: false,
          error: 'Rate limit exceeded',
          retryAfter: Math.ceil((entry.resetTime - now) / 1000),
        });
        return;
      }
      entry.count++;
    } else {
      rateLimitStore.set(key, {
        count: 1,
        resetTime: now + windowMs,
      });
    }

    next();
  };
}

/**
 * Clean up expired rate limit entries periodically
 */
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitStore) {
    if (now >= entry.resetTime) {
      rateLimitStore.delete(key);
    }
  }
}, 60000);

// ============================================
// Feature Flag Middleware
// ============================================

/**
 * Check if feature is enabled for tenant
 */
export function requireFeature(
  feature: string
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const tenant = storage.getTenantById(req.user.tenantId);
    if (!tenant || !tenant.settings) {
      res.status(500).json({
        success: false,
        error: 'Tenant not found',
      });
      return;
    }

    const features = tenant.settings.features as Record<string, boolean>;
    if (!features[feature]) {
      res.status(403).json({
        success: false,
        error: `Feature '${feature}' is not enabled for your plan`,
      });
      return;
    }

    next();
  };
}

// ============================================
// Audit Logging Middleware
// ============================================

/**
 * Automatically log API actions for audit
 */
export function auditLog(
  action: string,
  getResource: (req: express.Request) => { resource: string; resourceId?: string } | null
): express.RequestHandler {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    // Store original end function
    const originalEnd = res.end.bind(res);
    
    // Override end function
    (res as any).end = function (...args: any[]) {
      // Log after response
      if (req.user && req.tenant) {
        const resourceInfo = getResource(req);
        if (resourceInfo) {
          storage.createAuditLog({
            tenantId: req.user.tenantId,
            userId: req.user.id,
            userEmail: req.user.email,
            action: action as any,
            resource: resourceInfo.resource,
            resourceId: resourceInfo.resourceId,
            details: {
              method: req.method,
              path: req.path,
              statusCode: res.statusCode,
              body: req.method !== 'GET' ? req.body : undefined,
            },
            ipAddress: req.ip || req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
            status: res.statusCode < 400 ? 'success' : 'failure',
          });
        }
      }
      
      // Call original end
      return originalEnd(...args);
    };

    next();
  };
}

export default {
  authenticate,
  optionalAuth,
  requirePermission,
  requireAnyPermission,
  requireAdmin,
  requireRole,
  tenantIsolation,
  validateTenantResource,
  rateLimitByApiKey,
  requireFeature,
  auditLog,
};
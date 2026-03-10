// ============================================
// AutoGuard AI - Authentication Module
// ============================================

import type {
  User,
  Session,
  SSOConfig,
  LoginRequest,
  LoginResponse,
  CreateUserRequest,
  UserRole,
} from './types.js';
import * as storage from './enterprise-storage.js';
import { hashPassword, verifyPassword, encrypt, decrypt } from './encryption.js';

// Password storage (in production, use secure database)
const passwordStore: Map<string, string> = new Map();

// SSO configurations (in production, store in database)
const ssoConfigs: Map<string, SSOConfig> = new Map();

// ============================================
// Local Authentication
// ============================================

/**
 * Register a new user with email and password
 */
export function registerUser(
  data: CreateUserRequest & { password: string }
): { user: User; session: Session } | { error: string } {
  // Check if email already exists
  const existingUser = storage.getUserByEmail(data.email);
  if (existingUser) {
    return { error: 'Email already registered' };
  }

  // Validate password
  const passwordValidation = validatePassword(data.password);
  if (!passwordValidation.valid) {
    return { error: passwordValidation.error || 'Invalid password' };
  }

  // Check tenant limits
  const tenant = storage.getTenantById(data.tenantId);
  if (!tenant) {
    return { error: 'Tenant not found' };
  }

  if (tenant.limits.maxUsers > 0 && tenant.usage.users >= tenant.limits.maxUsers) {
    return { error: 'User limit reached for this tenant' };
  }

  // Create user
  const user = storage.createUser({
    email: data.email,
    name: data.name,
    role: data.role,
    tenantId: data.tenantId,
  });

  // Store hashed password
  const hashedPassword = hashPassword(data.password);
  passwordStore.set(user.id, hashedPassword);

  // Create session
  const session = storage.createSession({ userId: user.id });

  return { user, session };
}

/**
 * Login with email and password
 */
export function login(
  data: LoginRequest,
  ipAddress?: string,
  userAgent?: string
): LoginResponse | { error: string } {
  // Find user
  let user = storage.getUserByEmail(data.email);

  // If tenant slug provided, verify user belongs to tenant
  if (data.tenantSlug) {
    const tenant = storage.getTenantBySlug(data.tenantSlug);
    if (!tenant) {
      return { error: 'Tenant not found' };
    }
    if (user && user.tenantId !== tenant.id) {
      user = undefined;
    }
  }

  if (!user) {
    return { error: 'Invalid credentials' };
  }

  // Check user status
  if (user.status !== 'active') {
    return { error: 'Account is not active' };
  }

  // Verify password
  const storedPassword = passwordStore.get(user.id);
  if (!storedPassword || !verifyPassword(data.password, storedPassword)) {
    return { error: 'Invalid credentials' };
  }

  // Create session
  const session = storage.createSession({
    userId: user.id,
    ipAddress,
    userAgent,
  });

  // Update last login
  storage.updateUserLastLogin(user.id);

  return {
    user,
    token: session.token,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt,
  };
}

/**
 * Logout - invalidate session
 */
export function logout(token: string): boolean {
  const session = storage.getSessionByToken(token);
  if (session) {
    return storage.deleteSession(session.id);
  }
  return false;
}

/**
 * Refresh access token
 */
export function refreshToken(refreshToken: string): LoginResponse | { error: string } {
  const session = storage.getSessionByRefreshToken(refreshToken);
  if (!session) {
    return { error: 'Invalid refresh token' };
  }

  // Check if session expired
  if (new Date(session.expiresAt) < new Date()) {
    storage.deleteSession(session.id);
    return { error: 'Session expired' };
  }

  const user = storage.getUserById(session.userId);
  if (!user || user.status !== 'active') {
    storage.deleteSession(session.id);
    return { error: 'User not found or inactive' };
  }

  // Refresh session
  const newSession = storage.refreshSession(session.id);

  return {
    user,
    token: newSession!.token,
    refreshToken: newSession!.refreshToken,
    expiresAt: newSession!.expiresAt,
  };
}

/**
 * Change password
 */
export function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): boolean | { error: string } {
  const user = storage.getUserById(userId);
  if (!user) {
    return { error: 'User not found' };
  }

  const storedPassword = passwordStore.get(userId);
  if (!storedPassword || !verifyPassword(currentPassword, storedPassword)) {
    return { error: 'Current password is incorrect' };
  }

  const validation = validatePassword(newPassword);
  if (!validation.valid) {
    return { error: validation.error || 'Invalid password' };
  }

  passwordStore.set(userId, hashPassword(newPassword));
  return true;
}

/**
 * Validate password strength
 */
function validatePassword(password: string): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be less than 128 characters' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one number' };
  }
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one special character' };
  }
  return { valid: true };
}

// ============================================
// SSO / OAuth2 / OIDC Authentication
// ============================================

/**
 * Configure SSO for a tenant
 */
export function configureSSO(tenantId: string, config: Omit<SSOConfig, 'createdAt' | 'updatedAt'>): SSOConfig {
  const now = new Date().toISOString();
  
  // Encrypt sensitive data
  const ssoConfig: SSOConfig = {
    ...config,
    clientSecret: config.clientSecret ? encrypt(config.clientSecret) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  
  ssoConfigs.set(tenantId, ssoConfig);
  
  return ssoConfig;
}

/**
 * Get SSO configuration for a tenant
 */
export function getSSOConfig(tenantId: string): SSOConfig | undefined {
  return ssoConfigs.get(tenantId);
}

/**
 * Generate SSO authorization URL
 */
export function getSSOAuthorizationUrl(tenantId: string, state: string): string | { error: string } {
  const config = ssoConfigs.get(tenantId);
  if (!config || !config.enabled) {
    return { error: 'SSO not configured for this tenant' };
  }

  const params = new URLSearchParams({
    client_id: config.clientId || '',
    redirect_uri: config.redirectUri || '',
    response_type: 'code',
    scope: (config.scope || ['openid', 'email', 'profile']).join(' '),
    state,
  });

  return `${config.authorizationUrl}?${params.toString()}`;
}

/**
 * Handle OAuth2 callback and exchange code for tokens
 */
export async function handleSSOCallback(
  tenantId: string,
  code: string,
  _state: string
): Promise<LoginResponse | { error: string }> {
  const config = ssoConfigs.get(tenantId);
  if (!config || !config.enabled) {
    return { error: 'SSO not configured for this tenant' };
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch(config.tokenUrl!, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.redirectUri || '',
        client_id: config.clientId || '',
        client_secret: config.clientSecret ? decrypt(config.clientSecret) : '',
      }).toString(),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Token exchange failed:', errorText);
      return { error: 'Failed to exchange authorization code' };
    }

    const tokens = await tokenResponse.json();
    const accessToken = tokens.access_token;

    // Get user info
    const userInfoResponse = await fetch(config.userInfoUrl!, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!userInfoResponse.ok) {
      return { error: 'Failed to get user info' };
    }

    const userInfo = await userInfoResponse.json();

    // Find or create user
    let user = storage.getUserByEmail(userInfo.email);

    if (!user) {
      // Create user from SSO info
      const tenant = storage.getTenantById(tenantId);
      if (!tenant) {
        return { error: 'Tenant not found' };
      }

      user = storage.createUser({
        email: userInfo.email,
        name: userInfo.name || userInfo.email.split('@')[0],
        role: 'viewer', // Default role for SSO users
        tenantId,
      });

      // Store SSO ID
      storage.updateUser(user!.id, {
        ssoProvider: config.provider,
        ssoId: userInfo.sub,
      });
    } else {
      // Update last login
      storage.updateUserLastLogin(user.id);
    }

    // Create session
    const session = storage.createSession({ userId: user.id });

    return {
      user,
      token: session.token,
      refreshToken: session.refreshToken,
      expiresAt: session.expiresAt,
    };
  } catch (error) {
    console.error('SSO callback error:', error);
    return { error: 'SSO authentication failed' };
  }
}

/**
 * Disable SSO for a tenant
 */
export function disableSSO(tenantId: string): boolean {
  const config = ssoConfigs.get(tenantId);
  if (!config) return false;

  config.enabled = false;
  config.updatedAt = new Date().toISOString();
  ssoConfigs.set(tenantId, config);
  return true;
}

// ============================================
// Session Management
// ============================================

/**
 * Validate access token and get user
 */
export function validateToken(token: string): { user: User; session: Session } | null {
  const session = storage.getSessionByToken(token);
  if (!session) return null;

  // Check if session expired
  if (new Date(session.expiresAt) < new Date()) {
    storage.deleteSession(session.id);
    return null;
  }

  const user = storage.getUserById(session.userId);
  if (!user || user.status !== 'active') {
    storage.deleteSession(session.id);
    return null;
  }

  return { user, session };
}

/**
 * Get all sessions for a user
 */
export function getUserSessions(userId: string): Session[] {
  const sessions: Session[] = [];
  for (const session of storage._getStorage().sessions.values()) {
    if (session.userId === userId) {
      sessions.push(session);
    }
  }
  return sessions.sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/**
 * Revoke a specific session
 */
export function revokeSession(sessionId: string, userId: string): boolean {
  const session = storage._getStorage().sessions.get(sessionId);
  if (!session || session.userId !== userId) {
    return false;
  }
  return storage.deleteSession(sessionId);
}

/**
 * Revoke all other sessions for a user
 */
export function revokeOtherSessions(currentSessionId: string, userId: string): number {
  let count = 0;
  for (const [id, session] of storage._getStorage().sessions) {
    if (session.userId === userId && id !== currentSessionId) {
      storage.deleteSession(id);
      count++;
    }
  }
  return count;
}

// ============================================
// User Management
// ============================================

/**
 * Update user profile
 */
export function updateUserProfile(
  userId: string,
  updates: { name?: string; avatar?: string }
): User | { error: string } {
  const user = storage.getUserById(userId);
  if (!user) {
    return { error: 'User not found' };
  }

  const updated = storage.updateUser(userId, updates);
  return updated || { error: 'Failed to update user' };
}

/**
 * Update user role (admin only)
 */
export function updateUserRole(
  userId: string,
  newRole: UserRole,
  adminTenantId: string
): User | { error: string } {
  const user = storage.getUserById(userId);
  if (!user) {
    return { error: 'User not found' };
  }

  if (user.tenantId !== adminTenantId) {
    return { error: 'User not in your tenant' };
  }

  const updated = storage.updateUser(userId, { role: newRole });
  return updated || { error: 'Failed to update user role' };
}

/**
 * Deactivate user
 */
export function deactivateUser(userId: string, adminTenantId: string): User | { error: string } {
  const user = storage.getUserById(userId);
  if (!user) {
    return { error: 'User not found' };
  }

  if (user.tenantId !== adminTenantId) {
    return { error: 'User not in your tenant' };
  }

  const updated = storage.updateUser(userId, { status: 'inactive' });
  
  // Revoke all sessions
  storage.deleteSessionsByUser(userId);
  
  return updated!;
}

/**
 * Reactivate user
 */
export function reactivateUser(userId: string, adminTenantId: string): User | { error: string } {
  const user = storage.getUserById(userId);
  if (!user) {
    return { error: 'User not found' };
  }

  if (user.tenantId !== adminTenantId) {
    return { error: 'User not in your tenant' };
  }

  return storage.updateUser(userId, { status: 'active' })!;
}

export default {
  registerUser,
  login,
  logout,
  refreshToken,
  changePassword,
  configureSSO,
  getSSOConfig,
  getSSOAuthorizationUrl,
  handleSSOCallback,
  disableSSO,
  validateToken,
  getUserSessions,
  revokeSession,
  revokeOtherSessions,
  updateUserProfile,
  updateUserRole,
  deactivateUser,
  reactivateUser,
};
// ============================================
// AutoGuard AI - Enterprise Storage Module
// ============================================

import type {
  Tenant,
  User,
  Session,
  ApiKey,
  ApiKeyRotation,
  Role,
  AuditLog,
  ComplianceReport,
  AlertRuleConfig,
  TenantSettings,
  TenantLimits,
  TenantUsage,
  Permission,
  UserRole,
  ApiKeyScope,
} from './types.js';
import { hashApiKey, generateToken, getKeyPrefix } from './encryption.js';

// ============================================
// In-Memory Storage (Replace with Database in Production)
// ============================================

interface EnterpriseStorage {
  tenants: Map<string, Tenant>;
  users: Map<string, User>;
  sessions: Map<string, Session>;
  apiKeys: Map<string, ApiKey>;
  apiKeyRotations: Map<string, ApiKeyRotation[]>;
  roles: Map<string, Role>;
  auditLogs: AuditLog[];
  complianceReports: Map<string, ComplianceReport[]>;
  alertConfigs: Map<string, AlertRuleConfig[]>;
  tenantAgents: Map<string, Set<string>>; // tenantId -> agentIds
}

const storage: EnterpriseStorage = {
  tenants: new Map(),
  users: new Map(),
  sessions: new Map(),
  apiKeys: new Map(),
  apiKeyRotations: new Map(),
  roles: new Map(),
  auditLogs: [],
  complianceReports: new Map(),
  alertConfigs: new Map(),
  tenantAgents: new Map(),
};

// ============================================
// Helper Functions
// ============================================

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function getDefaultTenantSettings(): TenantSettings {
  return {
    branding: {
      companyName: 'AutoGuard AI',
    },
    features: {
      sso: false,
      auditLogs: true,
      complianceReports: false,
      apiKeys: true,
      customRoles: false,
    },
    dataRetention: {
      logs: 30,
      alerts: 90,
      auditLogs: 365,
    },
  };
}

function getDefaultTenantLimits(plan: Tenant['plan']): TenantLimits {
  const limits: Record<Tenant['plan'], TenantLimits> = {
    free: {
      maxAgents: 5,
      maxUsers: 3,
      maxApiKeys: 2,
      maxStorageMb: 100,
    },
    starter: {
      maxAgents: 20,
      maxUsers: 10,
      maxApiKeys: 10,
      maxStorageMb: 1000,
    },
    professional: {
      maxAgents: 100,
      maxUsers: 50,
      maxApiKeys: 50,
      maxStorageMb: 10000,
    },
    enterprise: {
      maxAgents: -1, // Unlimited
      maxUsers: -1,
      maxApiKeys: -1,
      maxStorageMb: -1,
    },
  };
  return limits[plan];
}

function getDefaultTenantUsage(): TenantUsage {
  return {
    agents: 0,
    users: 0,
    apiKeys: 0,
    storageMb: 0,
  };
}

// ============================================
// Tenant Operations
// ============================================

export function createTenant(data: {
  name: string;
  slug: string;
  plan?: Tenant['plan'];
}): Tenant {
  const now = new Date().toISOString();
  
  const tenant: Tenant = {
    id: generateId(),
    name: data.name,
    slug: data.slug,
    plan: data.plan || 'free',
    status: 'active',
    settings: getDefaultTenantSettings(),
    limits: getDefaultTenantLimits(data.plan || 'free'),
    usage: getDefaultTenantUsage(),
    createdAt: now,
    updatedAt: now,
  };
  
  storage.tenants.set(tenant.id, tenant);
  storage.tenantAgents.set(tenant.id, new Set());
  
  // Create default roles
  createDefaultRoles(tenant.id);
  
  return tenant;
}

export function getTenantById(id: string): Tenant | undefined {
  return storage.tenants.get(id);
}

export function getTenantBySlug(slug: string): Tenant | undefined {
  return Array.from(storage.tenants.values()).find(t => t.slug === slug);
}

export function updateTenant(id: string, updates: Partial<Tenant>): Tenant | undefined {
  const tenant = storage.tenants.get(id);
  if (!tenant) return undefined;
  
  const updated = {
    ...tenant,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  
  storage.tenants.set(id, updated);
  return updated;
}

export function updateTenantSettings(id: string, settings: Partial<TenantSettings>): Tenant | undefined {
  const tenant = storage.tenants.get(id);
  if (!tenant) return undefined;
  
  tenant.settings = {
    ...tenant.settings,
    ...settings,
  };
  tenant.updatedAt = new Date().toISOString();
  
  storage.tenants.set(id, tenant);
  return tenant;
}

export function updateTenantUsage(id: string, usage: Partial<TenantUsage>): void {
  const tenant = storage.tenants.get(id);
  if (!tenant) return;
  
  tenant.usage = {
    ...tenant.usage,
    ...usage,
  };
  storage.tenants.set(id, tenant);
}

export function getAllTenants(): Tenant[] {
  return Array.from(storage.tenants.values());
}

export function deleteTenant(id: string): boolean {
  const tenant = storage.tenants.get(id);
  if (!tenant) return false;
  
  // Clean up related data
  storage.tenants.delete(id);
  storage.tenantAgents.delete(id);
  
  // Remove users from this tenant
  for (const [userId, user] of storage.users) {
    if (user.tenantId === id) {
      storage.users.delete(userId);
    }
  }
  
  // Remove API keys for this tenant
  for (const [keyId, apiKey] of storage.apiKeys) {
    if (apiKey.tenantId === id) {
      storage.apiKeys.delete(keyId);
    }
  }
  
  return true;
}

// ============================================
// User Operations
// ============================================

export function createUser(data: {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
  password?: string;
}): User {
  const now = new Date().toISOString();
  
  const user: User = {
    id: generateId(),
    email: data.email,
    name: data.name,
    role: data.role,
    tenantId: data.tenantId,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  
  storage.users.set(user.id, user);
  
  // Update tenant usage
  const tenant = storage.tenants.get(data.tenantId);
  if (tenant) {
    updateTenantUsage(data.tenantId, { users: tenant.usage.users + 1 });
  }
  
  return user;
}

export function getUserById(id: string): User | undefined {
  return storage.users.get(id);
}

export function getUserByEmail(email: string): User | undefined {
  return Array.from(storage.users.values()).find(u => u.email === email);
}

export function getUsersByTenant(tenantId: string): User[] {
  return Array.from(storage.users.values()).filter(u => u.tenantId === tenantId);
}

export function updateUser(id: string, updates: Partial<User>): User | undefined {
  const user = storage.users.get(id);
  if (!user) return undefined;
  
  const updated = {
    ...user,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  
  storage.users.set(id, updated);
  return updated;
}

export function updateUserLastLogin(id: string): void {
  const user = storage.users.get(id);
  if (user) {
    user.lastLoginAt = new Date().toISOString();
    storage.users.set(id, user);
  }
}

export function deleteUser(id: string): boolean {
  const user = storage.users.get(id);
  if (!user) return false;
  
  storage.users.delete(id);
  
  // Update tenant usage
  const tenant = storage.tenants.get(user.tenantId);
  if (tenant) {
    updateTenantUsage(user.tenantId, { users: Math.max(0, tenant.usage.users - 1) });
  }
  
  return true;
}

// ============================================
// Session Operations
// ============================================

export function createSession(data: {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}): Session {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours
  
  const session: Session = {
    id: generateId(),
    userId: data.userId,
    token: generateToken(32),
    refreshToken: generateToken(32),
    expiresAt: expiresAt.toISOString(),
    createdAt: now.toISOString(),
    ipAddress: data.ipAddress,
    userAgent: data.userAgent,
  };
  
  storage.sessions.set(session.id, session);
  return session;
}

export function getSessionByToken(token: string): Session | undefined {
  return Array.from(storage.sessions.values()).find(s => s.token === token);
}

export function getSessionByRefreshToken(refreshToken: string): Session | undefined {
  return Array.from(storage.sessions.values()).find(s => s.refreshToken === refreshToken);
}

export function refreshSession(sessionId: string): Session | undefined {
  const session = storage.sessions.get(sessionId);
  if (!session) return undefined;
  
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  
  session.token = generateToken(32);
  session.expiresAt = expiresAt.toISOString();
  
  storage.sessions.set(sessionId, session);
  return session;
}

export function deleteSession(id: string): boolean {
  return storage.sessions.delete(id);
}

export function deleteSessionsByUser(userId: string): number {
  let count = 0;
  for (const [id, session] of storage.sessions) {
    if (session.userId === userId) {
      storage.sessions.delete(id);
      count++;
    }
  }
  return count;
}

export function cleanExpiredSessions(): number {
  const now = new Date();
  let count = 0;
  for (const [id, session] of storage.sessions) {
    if (new Date(session.expiresAt) < now) {
      storage.sessions.delete(id);
      count++;
    }
  }
  return count;
}

// ============================================
// API Key Operations
// ============================================

export function createApiKey(data: {
  tenantId: string;
  userId: string;
  name: string;
  scopes: ApiKeyScope[];
  rateLimit?: number;
  expiresAt?: string;
  rotationReminderDays?: number;
}): { apiKey: ApiKey; plainKey: string } {
  const now = new Date().toISOString();
  const plainKey = generateToken(32);
  
  const apiKey: ApiKey = {
    id: generateId(),
    tenantId: data.tenantId,
    userId: data.userId,
    name: data.name,
    keyHash: hashApiKey(plainKey),
    keyPrefix: getKeyPrefix(plainKey),
    scopes: data.scopes,
    rateLimit: data.rateLimit || 100,
    expiresAt: data.expiresAt,
    rotationReminderDays: data.rotationReminderDays,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  
  storage.apiKeys.set(apiKey.id, apiKey);
  
  // Update tenant usage
  const tenant = storage.tenants.get(data.tenantId);
  if (tenant) {
    updateTenantUsage(data.tenantId, { apiKeys: tenant.usage.apiKeys + 1 });
  }
  
  return { apiKey, plainKey };
}

export function getApiKeyById(id: string): ApiKey | undefined {
  return storage.apiKeys.get(id);
}

export function getApiKeysByTenant(tenantId: string): ApiKey[] {
  return Array.from(storage.apiKeys.values()).filter(k => k.tenantId === tenantId);
}

export function getApiKeysByUser(userId: string): ApiKey[] {
  return Array.from(storage.apiKeys.values()).filter(k => k.userId === userId);
}

export function validateApiKey(key: string): ApiKey | null {
  const keyHash = hashApiKey(key);
  
  for (const apiKey of storage.apiKeys.values()) {
    if (apiKey.keyHash === keyHash && apiKey.status === 'active') {
      // Check expiration
      if (apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date()) {
        apiKey.status = 'expired';
        storage.apiKeys.set(apiKey.id, apiKey);
        return null;
      }
      
      // Update last used
      apiKey.lastUsedAt = new Date().toISOString();
      storage.apiKeys.set(apiKey.id, apiKey);
      
      return apiKey;
    }
  }
  
  return null;
}

export function revokeApiKey(id: string): ApiKey | undefined {
  const apiKey = storage.apiKeys.get(id);
  if (!apiKey) return undefined;
  
  apiKey.status = 'revoked';
  apiKey.updatedAt = new Date().toISOString();
  
  storage.apiKeys.set(id, apiKey);
  return apiKey;
}

export function rotateApiKey(id: string, rotatedBy: string, reason: ApiKeyRotation['reason']): { apiKey: ApiKey; plainKey: string } | undefined {
  const apiKey = storage.apiKeys.get(id);
  if (!apiKey) return undefined;
  
  const plainKey = generateToken(32);
  const oldKeyHash = apiKey.keyHash;
  const newKeyHash = hashApiKey(plainKey);
  
  // Record rotation
  const rotation: ApiKeyRotation = {
    id: generateId(),
    apiKeyId: id,
    oldKeyHash,
    newKeyHash,
    rotatedBy,
    rotatedAt: new Date().toISOString(),
    reason,
  };
  
  if (!storage.apiKeyRotations.has(id)) {
    storage.apiKeyRotations.set(id, []);
  }
  storage.apiKeyRotations.get(id)!.push(rotation);
  
  // Update API key
  apiKey.keyHash = newKeyHash;
  apiKey.keyPrefix = getKeyPrefix(plainKey);
  apiKey.updatedAt = new Date().toISOString();
  apiKey.lastUsedAt = undefined;
  
  storage.apiKeys.set(id, apiKey);
  
  return { apiKey, plainKey };
}

export function getApiKeyRotations(apiKeyId: string): ApiKeyRotation[] {
  return storage.apiKeyRotations.get(apiKeyId) || [];
}

export function deleteApiKey(id: string): boolean {
  const apiKey = storage.apiKeys.get(id);
  if (!apiKey) return false;
  
  storage.apiKeys.delete(id);
  
  // Update tenant usage
  const tenant = storage.tenants.get(apiKey.tenantId);
  if (tenant) {
    updateTenantUsage(apiKey.tenantId, { apiKeys: Math.max(0, tenant.usage.apiKeys - 1) });
  }
  
  return true;
}

// ============================================
// Role Operations
// ============================================

function createDefaultRoles(tenantId: string): void {
  const defaultRoles: Array<{ name: string; description: string; permissions: Permission[] }> = [
    {
      name: 'admin',
      description: 'Full administrative access',
      permissions: [
        { resource: 'agents', actions: ['create', 'read', 'update', 'delete', 'admin'] },
        { resource: 'logs', actions: ['read', 'admin'] },
        { resource: 'alerts', actions: ['create', 'read', 'update', 'delete', 'admin'] },
        { resource: 'settings', actions: ['read', 'update', 'admin'] },
        { resource: 'users', actions: ['create', 'read', 'update', 'delete', 'admin'] },
        { resource: 'apikeys', actions: ['create', 'read', 'update', 'delete', 'admin'] },
        { resource: 'tenants', actions: ['read', 'update', 'admin'] },
        { resource: 'auditlogs', actions: ['read', 'export'] },
        { resource: 'reports', actions: ['create', 'read', 'export'] },
      ],
    },
    {
      name: 'manager',
      description: 'Team management access',
      permissions: [
        { resource: 'agents', actions: ['create', 'read', 'update', 'delete'] },
        { resource: 'logs', actions: ['read'] },
        { resource: 'alerts', actions: ['create', 'read', 'update'] },
        { resource: 'settings', actions: ['read'] },
        { resource: 'users', actions: ['read', 'update'] },
        { resource: 'apikeys', actions: ['create', 'read', 'update'] },
        { resource: 'auditlogs', actions: ['read'] },
        { resource: 'reports', actions: ['create', 'read', 'export'] },
      ],
    },
    {
      name: 'analyst',
      description: 'Analysis and monitoring access',
      permissions: [
        { resource: 'agents', actions: ['read'] },
        { resource: 'logs', actions: ['read'] },
        { resource: 'alerts', actions: ['read', 'update'] },
        { resource: 'auditlogs', actions: ['read'] },
        { resource: 'reports', actions: ['read', 'export'] },
      ],
    },
    {
      name: 'viewer',
      description: 'Read-only access',
      permissions: [
        { resource: 'agents', actions: ['read'] },
        { resource: 'logs', actions: ['read'] },
        { resource: 'alerts', actions: ['read'] },
      ],
    },
  ];
  
  const now = new Date().toISOString();
  
  for (const roleData of defaultRoles) {
    const role: Role = {
      id: generateId(),
      tenantId,
      name: roleData.name,
      description: roleData.description,
      isSystem: true,
      permissions: roleData.permissions,
      createdAt: now,
      updatedAt: now,
    };
    
    storage.roles.set(role.id, role);
  }
}

export function getRolesByTenant(tenantId: string): Role[] {
  return Array.from(storage.roles.values()).filter(r => r.tenantId === tenantId);
}

export function getRoleById(id: string): Role | undefined {
  return storage.roles.get(id);
}

export function getRoleByName(tenantId: string, name: string): Role | undefined {
  return Array.from(storage.roles.values()).find(
    r => r.tenantId === tenantId && r.name === name
  );
}

export function createRole(data: {
  tenantId: string;
  name: string;
  description: string;
  permissions: Permission[];
}): Role {
  const now = new Date().toISOString();
  
  const role: Role = {
    id: generateId(),
    tenantId: data.tenantId,
    name: data.name,
    description: data.description,
    isSystem: false,
    permissions: data.permissions,
    createdAt: now,
    updatedAt: now,
  };
  
  storage.roles.set(role.id, role);
  return role;
}

export function updateRole(id: string, updates: Partial<Role>): Role | undefined {
  const role = storage.roles.get(id);
  if (!role || role.isSystem) return undefined;
  
  const updated = {
    ...role,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  
  storage.roles.set(id, updated);
  return updated;
}

export function deleteRole(id: string): boolean {
  const role = storage.roles.get(id);
  if (!role || role.isSystem) return false;
  
  return storage.roles.delete(id);
}

// Permission checking
export function hasPermission(
  role: Role,
  resource: Permission['resource'],
  action: Permission['actions'][0]
): boolean {
  for (const permission of role.permissions) {
    if (permission.resource === resource) {
      if (permission.actions.includes('admin') || permission.actions.includes(action)) {
        return true;
      }
    }
  }
  return false;
}

// ============================================
// Audit Log Operations
// ============================================

export function createAuditLog(data: {
  tenantId: string;
  userId?: string;
  userEmail?: string;
  action: AuditLog['action'];
  resource: string;
  resourceId?: string;
  details: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  status: 'success' | 'failure';
  errorMessage?: string;
}): AuditLog {
  const log: AuditLog = {
    id: generateId(),
    ...data,
    timestamp: new Date().toISOString(),
  };
  
  storage.auditLogs.push(log);
  return log;
}

export function getAuditLogsByTenant(
  tenantId: string,
  options?: {
    userId?: string;
    action?: AuditLog['action'];
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }
): AuditLog[] {
  let logs = storage.auditLogs.filter(l => l.tenantId === tenantId);
  
  if (options?.userId) {
    logs = logs.filter(l => l.userId === options.userId);
  }
  
  if (options?.action) {
    logs = logs.filter(l => l.action === options.action);
  }
  
  if (options?.startDate) {
    const start = new Date(options.startDate);
    logs = logs.filter(l => new Date(l.timestamp) >= start);
  }
  
  if (options?.endDate) {
    const end = new Date(options.endDate);
    logs = logs.filter(l => new Date(l.timestamp) <= end);
  }
  
  // Sort by timestamp descending
  logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  
  if (options?.offset) {
    logs = logs.slice(options.offset);
  }
  
  if (options?.limit) {
    logs = logs.slice(0, options.limit);
  }
  
  return logs;
}

export function getAuditLogStats(tenantId: string, days: number = 30): {
  total: number;
  byAction: Record<string, number>;
  byUser: Record<string, number>;
  failures: number;
} {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  const logs = storage.auditLogs.filter(
    l => l.tenantId === tenantId && new Date(l.timestamp) >= startDate
  );
  
  const byAction: Record<string, number> = {};
  const byUser: Record<string, number> = {};
  let failures = 0;
  
  for (const log of logs) {
    byAction[log.action] = (byAction[log.action] || 0) + 1;
    if (log.userEmail) {
      byUser[log.userEmail] = (byUser[log.userEmail] || 0) + 1;
    }
    if (log.status === 'failure') {
      failures++;
    }
  }
  
  return {
    total: logs.length,
    byAction,
    byUser,
    failures,
  };
}

// ============================================
// Compliance Report Operations
// ============================================

export function createComplianceReport(data: {
  tenantId: string;
  type: ComplianceReport['type'];
  name: string;
  periodStart: string;
  periodEnd: string;
  format: ComplianceReport['format'];
  generatedBy?: string;
}): ComplianceReport {
  const now = new Date().toISOString();
  
  const report: ComplianceReport = {
    id: generateId(),
    tenantId: data.tenantId,
    type: data.type,
    name: data.name,
    period: {
      start: data.periodStart,
      end: data.periodEnd,
    },
    status: 'pending',
    format: data.format,
    generatedBy: data.generatedBy,
    createdAt: now,
  };
  
  if (!storage.complianceReports.has(data.tenantId)) {
    storage.complianceReports.set(data.tenantId, []);
  }
  storage.complianceReports.get(data.tenantId)!.push(report);
  
  return report;
}

export function getComplianceReportsByTenant(tenantId: string): ComplianceReport[] {
  return storage.complianceReports.get(tenantId) || [];
}

export function getComplianceReportById(id: string): ComplianceReport | undefined {
  for (const reports of storage.complianceReports.values()) {
    const report = reports.find(r => r.id === id);
    if (report) return report;
  }
  return undefined;
}

export function updateComplianceReport(
  id: string,
  updates: Partial<ComplianceReport>
): ComplianceReport | undefined {
  for (const [tenantId, reports] of storage.complianceReports) {
    const index = reports.findIndex(r => r.id === id);
    if (index !== -1) {
      reports[index] = { ...reports[index], ...updates };
      storage.complianceReports.set(tenantId, reports);
      return reports[index];
    }
  }
  return undefined;
}

// ============================================
// Alert Config Operations
// ============================================

export function createAlertConfig(data: {
  tenantId: string;
  name: string;
  description: string;
  type: AlertRuleConfig['type'];
  metric: string;
  condition: AlertRuleConfig['condition'];
  severity: AlertRuleConfig['severity'];
  channels: AlertRuleConfig['channels'];
  cooldownMinutes?: number;
}): AlertRuleConfig {
  const now = new Date().toISOString();
  
  const config: AlertRuleConfig = {
    id: generateId(),
    tenantId: data.tenantId,
    name: data.name,
    description: data.description,
    type: data.type,
    metric: data.metric,
    condition: data.condition,
    severity: data.severity,
    channels: data.channels,
    enabled: true,
    cooldownMinutes: data.cooldownMinutes || 5,
    createdAt: now,
    updatedAt: now,
  };
  
  if (!storage.alertConfigs.has(data.tenantId)) {
    storage.alertConfigs.set(data.tenantId, []);
  }
  storage.alertConfigs.get(data.tenantId)!.push(config);
  
  return config;
}

export function getAlertConfigsByTenant(tenantId: string): AlertRuleConfig[] {
  return storage.alertConfigs.get(tenantId) || [];
}

export function getAlertConfigById(id: string): AlertRuleConfig | undefined {
  for (const configs of storage.alertConfigs.values()) {
    const config = configs.find(c => c.id === id);
    if (config) return config;
  }
  return undefined;
}

export function updateAlertConfig(
  id: string,
  updates: Partial<AlertRuleConfig>
): AlertRuleConfig | undefined {
  for (const [tenantId, configs] of storage.alertConfigs) {
    const index = configs.findIndex(c => c.id === id);
    if (index !== -1) {
      configs[index] = {
        ...configs[index],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      storage.alertConfigs.set(tenantId, configs);
      return configs[index];
    }
  }
  return undefined;
}

export function deleteAlertConfig(id: string): boolean {
  for (const [tenantId, configs] of storage.alertConfigs) {
    const index = configs.findIndex(c => c.id === id);
    if (index !== -1) {
      configs.splice(index, 1);
      storage.alertConfigs.set(tenantId, configs);
      return true;
    }
  }
  return false;
}

// ============================================
// Tenant Agent Association
// ============================================

export function associateAgentWithTenant(tenantId: string, agentId: string): void {
  if (!storage.tenantAgents.has(tenantId)) {
    storage.tenantAgents.set(tenantId, new Set());
  }
  storage.tenantAgents.get(tenantId)!.add(agentId);
  
  // Update tenant usage
  const tenant = storage.tenants.get(tenantId);
  if (tenant) {
    updateTenantUsage(tenantId, { agents: storage.tenantAgents.get(tenantId)!.size });
  }
}

export function disassociateAgentFromTenant(tenantId: string, agentId: string): void {
  const agents = storage.tenantAgents.get(tenantId);
  if (agents) {
    agents.delete(agentId);
    
    // Update tenant usage
    const tenant = storage.tenants.get(tenantId);
    if (tenant) {
      updateTenantUsage(tenantId, { agents: agents.size });
    }
  }
}

export function getAgentsByTenant(tenantId: string): string[] {
  return Array.from(storage.tenantAgents.get(tenantId) || []);
}

export function getTenantForAgent(agentId: string): string | undefined {
  for (const [tenantId, agents] of storage.tenantAgents) {
    if (agents.has(agentId)) {
      return tenantId;
    }
  }
  return undefined;
}

// ============================================
// Cleanup and Maintenance
// ============================================

export function cleanupOldData(): void {
  // Clean expired sessions
  cleanExpiredSessions();
  
  // Clean old audit logs based on tenant retention settings
  for (const tenant of storage.tenants.values()) {
    const retentionDays = tenant.settings.dataRetention.auditLogs;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - retentionDays);
    
    // Remove old logs based on retention policy
    storage.auditLogs = storage.auditLogs.filter(
      l => !(l.tenantId === tenant.id && new Date(l.timestamp) < cutoff)
    );
  }
}

// ============================================
// Export for Testing
// ============================================

export function _getStorage(): EnterpriseStorage {
  return storage;
}

export function _clearStorage(): void {
  storage.tenants.clear();
  storage.users.clear();
  storage.sessions.clear();
  storage.apiKeys.clear();
  storage.apiKeyRotations.clear();
  storage.roles.clear();
  storage.auditLogs = [];
  storage.complianceReports.clear();
  storage.alertConfigs.clear();
  storage.tenantAgents.clear();
}
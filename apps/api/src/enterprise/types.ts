// ============================================
// AutoGuard AI Enterprise Types
// ============================================

// SSO / Authentication Types
export interface SSOConfig {
  enabled: boolean;
  provider: 'oauth2' | 'oidc' | 'saml';
  issuer?: string;
  authorizationUrl?: string;
  tokenUrl?: string;
  userInfoUrl?: string;
  clientId?: string;
  clientSecret?: string;
  redirectUri?: string;
  scope?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  role: UserRole;
  tenantId: string;
  ssoProvider?: string;
  ssoId?: string;
  status: 'active' | 'inactive' | 'suspended';
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'admin' | 'manager' | 'analyst' | 'viewer';

export interface Session {
  id: string;
  userId: string;
  token: string;
  refreshToken: string;
  expiresAt: string;
  createdAt: string;
  ipAddress?: string;
  userAgent?: string;
}

// Tenant Types
export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan: 'free' | 'starter' | 'professional' | 'enterprise';
  status: 'active' | 'suspended' | 'trial';
  settings: TenantSettings;
  limits: TenantLimits;
  usage: TenantUsage;
  createdAt: string;
  updatedAt: string;
}

export interface TenantSettings {
  branding: {
    logo?: string;
    primaryColor?: string;
    companyName: string;
  };
  features: {
    sso: boolean;
    auditLogs: boolean;
    complianceReports: boolean;
    apiKeys: boolean;
    customRoles: boolean;
  };
  dataRetention: {
    logs: number; // days
    alerts: number; // days
    auditLogs: number; // days
  };
}

export interface TenantLimits {
  maxAgents: number;
  maxUsers: number;
  maxApiKeys: number;
  maxStorageMb: number;
}

export interface TenantUsage {
  agents: number;
  users: number;
  apiKeys: number;
  storageMb: number;
}

// API Key Types
export interface ApiKey {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  keyHash: string;
  keyPrefix: string; // First 8 chars for identification
  scopes: ApiKeyScope[];
  rateLimit: number; // requests per minute
  expiresAt?: string;
  lastUsedAt?: string;
  rotationReminderDays?: number;
  status: 'active' | 'revoked' | 'expired';
  createdAt: string;
  updatedAt: string;
}

export type ApiKeyScope = 
  | 'agents:read' 
  | 'agents:write' 
  | 'logs:read' 
  | 'logs:write'
  | 'alerts:read' 
  | 'alerts:write' 
  | 'settings:read' 
  | 'settings:write'
  | 'admin:all';

export interface ApiKeyRotation {
  id: string;
  apiKeyId: string;
  oldKeyHash: string;
  newKeyHash: string;
  rotatedBy: string;
  rotatedAt: string;
  reason: 'scheduled' | 'manual' | 'compromised';
}

// RBAC Types
export interface Role {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  isSystem: boolean; // System roles can't be modified
  permissions: Permission[];
  createdAt: string;
  updatedAt: string;
}

export interface Permission {
  resource: PermissionResource;
  actions: PermissionAction[];
}

export type PermissionResource = 
  | 'agents' 
  | 'logs' 
  | 'alerts' 
  | 'settings' 
  | 'users' 
  | 'apikeys'
  | 'tenants' 
  | 'auditlogs'
  | 'reports';

export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'export' | 'admin';

// Audit Log Types
export interface AuditLog {
  id: string;
  tenantId: string;
  userId?: string;
  userEmail?: string;
  action: AuditAction;
  resource: string;
  resourceId?: string;
  details: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  status: 'success' | 'failure';
  errorMessage?: string;
  timestamp: string;
}

export type AuditAction =
  // Authentication
  | 'auth.login'
  | 'auth.logout'
  | 'auth.sso.login'
  | 'auth.sso.failed'
  | 'auth.token.refresh'
  | 'auth.password.change'
  // User management
  | 'user.create'
  | 'user.update'
  | 'user.delete'
  | 'user.role.change'
  // API Key management
  | 'apikey.create'
  | 'apikey.revoke'
  | 'apikey.rotate'
  // Agent management
  | 'agent.create'
  | 'agent.update'
  | 'agent.delete'
  // Tenant management
  | 'tenant.settings.update'
  | 'tenant.plan.change'
  // Settings
  | 'settings.thresholds.update'
  | 'settings.notifications.update'
  | 'settings.sso.update'
  // Reports
  | 'report.generate'
  | 'report.export'
  // Alerts
  | 'alert.acknowledge'
  | 'alert.resolve';

// Compliance Report Types
export interface ComplianceReport {
  id: string;
  tenantId: string;
  type: ComplianceReportType;
  name: string;
  period: {
    start: string;
    end: string;
  };
  status: 'pending' | 'generating' | 'completed' | 'failed';
  format: 'pdf' | 'csv' | 'json';
  downloadUrl?: string;
  generatedBy?: string;
  generatedAt?: string;
  expiresAt?: string;
  summary?: ComplianceSummary;
  createdAt: string;
}

export type ComplianceReportType = 
  | 'security_audit'
  | 'risk_assessment'
  | 'agent_activity'
  | 'access_control'
  | 'incident_summary'
  | 'data_retention';

export interface ComplianceSummary {
  totalEvents: number;
  riskEvents: number;
  criticalAlerts: number;
  resolvedAlerts: number;
  activeAgents: number;
  avgRiskScore: number;
  complianceScore: number;
}

// Monitoring / Prometheus Types
export interface PrometheusMetrics {
  agentsTotal: number;
  agentsByStatus: Record<string, number>;
  agentsByRiskLevel: Record<string, number>;
  behaviorLogsTotal: number;
  behaviorLogsLastHour: number;
  alertsTotal: number;
  alertsByStatus: Record<string, number>;
  alertsBySeverity: Record<string, number>;
  apiRequestsTotal: number;
  apiRequestsByEndpoint: Record<string, number>;
  apiLatencyMs: {
    p50: number;
    p95: number;
    p99: number;
  };
  wsConnections: number;
  errorsTotal: number;
}

// Alert Configuration Types
export interface AlertRuleConfig {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  type: 'threshold' | 'anomaly' | 'compound';
  metric: string;
  condition: AlertCondition;
  severity: 'info' | 'warning' | 'critical';
  channels: AlertChannel[];
  enabled: boolean;
  cooldownMinutes: number;
  lastTriggeredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AlertCondition {
  operator: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';
  threshold: number;
  duration?: number; // seconds
  aggregation?: 'avg' | 'sum' | 'max' | 'min' | 'count';
}

export interface AlertChannel {
  type: 'email' | 'webhook' | 'slack' | 'pagerduty';
  config: Record<string, string>;
  enabled: boolean;
}

// Request/Response Types
export interface LoginRequest {
  email: string;
  password: string;
  tenantSlug?: string;
}

export interface LoginResponse {
  user: User;
  token: string;
  refreshToken: string;
  expiresAt: string;
}

export interface SSOLoginRequest {
  provider: string;
  code: string;
  state: string;
}

export interface CreateUserRequest {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
}

export interface CreateApiKeyRequest {
  name: string;
  scopes: ApiKeyScope[];
  expiresAt?: string;
  rateLimit?: number;
  rotationReminderDays?: number;
}

export interface CreateTenantRequest {
  name: string;
  slug: string;
  plan: Tenant['plan'];
}

export interface GenerateReportRequest {
  type: ComplianceReportType;
  periodStart: string;
  periodEnd: string;
  format: 'pdf' | 'csv' | 'json';
}

// Encryption Types
export interface EncryptionConfig {
  algorithm: 'aes-256-gcm' | 'aes-256-cbc';
  keyId: string;
  keyVersion: number;
}
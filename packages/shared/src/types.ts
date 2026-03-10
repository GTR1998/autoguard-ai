// Agent types
export interface Agent {
  id: string;
  name: string;
  description: string;
  apiKey: string;
  status: AgentStatus;
  riskLevel: RiskLevel;
  createdAt: string;
  updatedAt: string;
}

export type AgentStatus = 'active' | 'inactive' | 'warning' | 'error';
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

// Behavior log types
export interface BehaviorLog {
  id: string;
  agentId: string;
  action: string;
  description: string;
  riskScore: number;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

// Risk assessment types
export interface RiskAssessment {
  agentId: string;
  overallRiskScore: number;
  riskLevel: RiskLevel;
  factors: RiskFactor[];
  lastUpdated: string;
}

export interface RiskFactor {
  name: string;
  score: number;
  weight: number;
  description: string;
}

// Alert types
export interface Alert {
  id: string;
  agentId: string;
  agentName: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  status: AlertStatus;
  createdAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  metadata?: Record<string, unknown>;
}

export type AlertType = 'risk_threshold' | 'behavior_anomaly' | 'agent_error' | 'system' | 'custom';
export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';

// Alert rule types
export interface AlertRule {
  id: string;
  name: string;
  description: string;
  type: AlertType;
  severity: AlertSeverity;
  conditions: AlertCondition[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AlertCondition {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';
  value: string | number;
}

// Settings types
export interface AppSettings {
  alertRules: AlertRule[];
  riskThresholds: RiskThresholds;
  notifications: NotificationSettings;
}

export interface RiskThresholds {
  low: number;
  medium: number;
  high: number;
  critical: number;
}

export interface NotificationSettings {
  emailEnabled: boolean;
  emailRecipients: string[];
  webhookEnabled: boolean;
  webhookUrl?: string;
  soundEnabled: boolean;
}

// API request/response types
export interface CreateAgentRequest {
  name: string;
  description: string;
  apiKey?: string;
}

export interface UpdateAgentRequest {
  name?: string;
  description?: string;
  status?: AgentStatus;
}

export interface CreateBehaviorLogRequest {
  agentId: string;
  action: string;
  description: string;
  riskScore: number;
  metadata?: Record<string, unknown>;
}

export interface CreateAlertRequest {
  agentId: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface AcknowledgeAlertRequest {
  acknowledgedBy: string;
}

export interface CreateAlertRuleRequest {
  name: string;
  description: string;
  type: AlertType;
  severity: AlertSeverity;
  conditions: AlertCondition[];
  enabled?: boolean;
}

export interface UpdateSettingsRequest {
  riskThresholds?: Partial<RiskThresholds>;
  notifications?: Partial<NotificationSettings>;
}

// WebSocket message types
export interface WSMessage {
  type: WSMessageType;
  payload: unknown;
}

export type WSMessageType =
  | 'agent:created'
  | 'agent:updated'
  | 'agent:deleted'
  | 'behavior:logged'
  | 'risk:updated'
  | 'alert:created'
  | 'alert:acknowledged'
  | 'alert:resolved'
  | 'heartbeat';

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// In-memory storage types
export interface Storage {
  agents: Agent[];
  behaviorLogs: BehaviorLog[];
  alerts: Alert[];
  alertRules: AlertRule[];
  settings: AppSettings;
}
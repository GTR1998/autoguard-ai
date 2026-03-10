import type { Agent, BehaviorLog, Alert, AlertRule, AppSettings, Storage } from '@autoguard-ai/shared';

// Default settings
const defaultSettings: AppSettings = {
  alertRules: [
    {
      id: 'rule-risk-high',
      name: 'High Risk Alert',
      description: 'Alert when agent risk level reaches high',
      type: 'risk_threshold',
      severity: 'high',
      conditions: [{ field: 'riskLevel', operator: 'eq', value: 'high' }],
      enabled: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: 'rule-risk-critical',
      name: 'Critical Risk Alert',
      description: 'Alert when agent risk level reaches critical',
      type: 'risk_threshold',
      severity: 'critical',
      conditions: [{ field: 'riskLevel', operator: 'eq', value: 'critical' }],
      enabled: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ],
  riskThresholds: {
    low: 0,
    medium: 25,
    high: 50,
    critical: 75
  },
  notifications: {
    emailEnabled: false,
    emailRecipients: [],
    webhookEnabled: false,
    soundEnabled: true
  }
};

// In-memory storage
const storage: Storage = {
  agents: [],
  behaviorLogs: [],
  alerts: [],
  alertRules: [...defaultSettings.alertRules],
  settings: defaultSettings
};

// Agent operations
export function getAllAgents(): Agent[] {
  return [...storage.agents];
}

export function getAgentById(id: string): Agent | undefined {
  return storage.agents.find(a => a.id === id);
}

export function getAgentByApiKey(apiKey: string): Agent | undefined {
  return storage.agents.find(a => a.apiKey === apiKey);
}

export function createAgent(agent: Agent): Agent {
  storage.agents.push(agent);
  return agent;
}

export function updateAgent(id: string, updates: Partial<Agent>): Agent | undefined {
  const index = storage.agents.findIndex(a => a.id === id);
  if (index === -1) return undefined;

  storage.agents[index] = { ...storage.agents[index], ...updates };
  return storage.agents[index];
}

export function deleteAgent(id: string): boolean {
  const index = storage.agents.findIndex(a => a.id === id);
  if (index === -1) return false;

  storage.agents.splice(index, 1);
  // Also delete related behavior logs
  storage.behaviorLogs = storage.behaviorLogs.filter(log => log.agentId !== id);
  // Also delete related alerts
  storage.alerts = storage.alerts.filter(alert => alert.agentId !== id);
  return true;
}

// Behavior log operations
export function getAllBehaviorLogs(): BehaviorLog[] {
  return [...storage.behaviorLogs];
}

export function getBehaviorLogsByAgentId(agentId: string): BehaviorLog[] {
  return storage.behaviorLogs
    .filter(log => log.agentId === agentId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function createBehaviorLog(log: BehaviorLog): BehaviorLog {
  storage.behaviorLogs.push(log);
  return log;
}

export function getRecentBehaviorLogs(agentId: string, limit: number = 50): BehaviorLog[] {
  return getBehaviorLogsByAgentId(agentId).slice(0, limit);
}

// Alert operations
export function getAllAlerts(): Alert[] {
  return [...storage.alerts].sort((a, b) => 
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getAlertsByStatus(status: Alert['status']): Alert[] {
  return storage.alerts.filter(a => a.status === status);
}

export function getAlertsByAgentId(agentId: string): Alert[] {
  return storage.alerts
    .filter(a => a.agentId === agentId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getActiveAlertsByAgentId(agentId: string): Alert[] {
  return storage.alerts.filter(a => a.agentId === agentId && a.status === 'active');
}

export function getAlertById(id: string): Alert | undefined {
  return storage.alerts.find(a => a.id === id);
}

export function createAlert(alert: Alert): Alert {
  storage.alerts.push(alert);
  return alert;
}

export function acknowledgeAlert(id: string, acknowledgedBy: string): Alert | undefined {
  const index = storage.alerts.findIndex(a => a.id === id);
  if (index === -1) return undefined;

  storage.alerts[index] = {
    ...storage.alerts[index],
    status: 'acknowledged',
    acknowledgedAt: new Date().toISOString(),
    acknowledgedBy
  };
  return storage.alerts[index];
}

export function resolveAlert(id: string): Alert | undefined {
  const index = storage.alerts.findIndex(a => a.id === id);
  if (index === -1) return undefined;

  storage.alerts[index] = {
    ...storage.alerts[index],
    status: 'resolved'
  };
  return storage.alerts[index];
}

export function getRecentAlerts(limit: number = 10): Alert[] {
  return getAllAlerts().slice(0, limit);
}

// Alert rule operations
export function getAllAlertRules(): AlertRule[] {
  return [...storage.alertRules];
}

export function getAlertRuleById(id: string): AlertRule | undefined {
  return storage.alertRules.find(r => r.id === id);
}

export function createAlertRule(rule: AlertRule): AlertRule {
  storage.alertRules.push(rule);
  return rule;
}

export function updateAlertRule(id: string, updates: Partial<AlertRule>): AlertRule | undefined {
  const index = storage.alertRules.findIndex(r => r.id === id);
  if (index === -1) return undefined;

  storage.alertRules[index] = { ...storage.alertRules[index], ...updates };
  return storage.alertRules[index];
}

export function deleteAlertRule(id: string): boolean {
  const index = storage.alertRules.findIndex(r => r.id === id);
  if (index === -1) return false;

  storage.alertRules.splice(index, 1);
  return true;
}

// Settings operations
export function getSettings(): AppSettings {
  return { ...storage.settings };
}

export function updateSettings(updates: Partial<AppSettings>): AppSettings {
  storage.settings = { ...storage.settings, ...updates };
  return storage.settings;
}

export function getRiskThresholds(): AppSettings['riskThresholds'] {
  return { ...storage.settings.riskThresholds };
}

export function updateRiskThresholds(thresholds: Partial<AppSettings['riskThresholds']>): AppSettings['riskThresholds'] {
  storage.settings.riskThresholds = { ...storage.settings.riskThresholds, ...thresholds };
  return storage.settings.riskThresholds;
}

export function getNotificationSettings(): AppSettings['notifications'] {
  return { ...storage.settings.notifications };
}

export function updateNotificationSettings(settings: Partial<AppSettings['notifications']>): AppSettings['notifications'] {
  storage.settings.notifications = { ...storage.settings.notifications, ...settings };
  return storage.settings.notifications;
}

// Statistics
export function getStatistics() {
  const agents = storage.agents;
  const logs = storage.behaviorLogs;
  const alerts = storage.alerts;

  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const dayAgo = now - 24 * 60 * 60 * 1000;

  const recentLogs = logs.filter(l => new Date(l.timestamp).getTime() > hourAgo);
  const todayLogs = logs.filter(l => new Date(l.timestamp).getTime() > dayAgo);

  const riskDistribution = {
    low: agents.filter(a => a.riskLevel === 'low').length,
    medium: agents.filter(a => a.riskLevel === 'medium').length,
    high: agents.filter(a => a.riskLevel === 'high').length,
    critical: agents.filter(a => a.riskLevel === 'critical').length
  };

  const alertStats = {
    active: alerts.filter(a => a.status === 'active').length,
    acknowledged: alerts.filter(a => a.status === 'acknowledged').length,
    resolved: alerts.filter(a => a.status === 'resolved').length,
    total: alerts.length
  };

  return {
    agents: {
      total: agents.length,
      active: agents.filter(a => a.status === 'active').length,
      inactive: agents.filter(a => a.status === 'inactive').length
    },
    logs: {
      total: logs.length,
      lastHour: recentLogs.length,
      lastDay: todayLogs.length
    },
    riskDistribution,
    alerts: alertStats,
    behaviorTypes: getBehaviorTypeStats(logs)
  };
}

function getBehaviorTypeStats(logs: BehaviorLog[]): Record<string, number> {
  const stats: Record<string, number> = {};
  logs.forEach(log => {
    stats[log.action] = (stats[log.action] || 0) + 1;
  });
  return stats;
}

export { storage };
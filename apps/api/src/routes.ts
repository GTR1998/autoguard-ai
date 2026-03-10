import express from 'express';
import type {
  Agent,
  BehaviorLog,
  CreateAgentRequest,
  UpdateAgentRequest,
  CreateBehaviorLogRequest,
  CreateAlertRequest,
  AcknowledgeAlertRequest,
  CreateAlertRuleRequest,
  UpdateSettingsRequest,
  ApiResponse,
  RiskAssessment,
  Alert,
  RiskLevel,
  RiskFactor
} from '@autoguard-ai/shared';
import * as storage from './storage.js';
import { broadcast } from './websocket.js';
import testingRoutes from './testing-routes.js';

// Utility functions (copied from shared to avoid module resolution issues)
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

function generateApiKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let key = 'ag-';
  for (let i = 0; i < 32; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
}

function scoreToRiskLevel(score: number): RiskLevel {
  if (score < 25) return 'low';
  if (score < 50) return 'medium';
  if (score < 75) return 'high';
  return 'critical';
}

function generateRiskAssessment(agent: Agent, logs: BehaviorLog[]): RiskAssessment {
  const agentLogs = logs.filter(log => log.agentId === agent.id);
  const overallScore = calculateRiskScore(agentLogs);
  const factors = generateRiskFactors(agentLogs);

  return {
    agentId: agent.id,
    overallRiskScore: overallScore,
    riskLevel: scoreToRiskLevel(overallScore),
    factors,
    lastUpdated: new Date().toISOString()
  };
}

function calculateRiskScore(logs: BehaviorLog[]): number {
  if (logs.length === 0) return 0;
  const totalScore = logs.reduce((sum, log) => sum + log.riskScore, 0);
  const avgScore = totalScore / logs.length;
  const recentLogs = logs.slice(-10);
  const recentTotal = recentLogs.reduce((sum, log) => sum + log.riskScore, 0);
  const recentAvg = recentTotal / recentLogs.length;
  return Math.round(recentAvg * 0.6 + avgScore * 0.4);
}

function generateRiskFactors(logs: BehaviorLog[]): RiskFactor[] {
  const factors: RiskFactor[] = [];
  const recentLogs = logs.filter(log => {
    const logTime = new Date(log.timestamp).getTime();
    const hourAgo = Date.now() - 60 * 60 * 1000;
    return logTime > hourAgo;
  });

  factors.push({
    name: 'Activity Frequency',
    score: Math.min(recentLogs.length * 10, 100),
    weight: 0.2,
    description: `Recent activity: ${recentLogs.length} actions in the last hour`
  });

  const highRiskLogs = logs.filter(log => log.riskScore >= 75);
  factors.push({
    name: 'High-Risk Actions',
    score: highRiskLogs.length > 0 ? Math.min(highRiskLogs.length * 25, 100) : 0,
    weight: 0.3,
    description: `${highRiskLogs.length} high-risk actions detected`
  });

  return factors;
}

const router = express.Router();

// Auth middleware
function authenticate(req: express.Request, res: express.Response, next: express.NextFunction) {
  const apiKey = req.headers['x-api-key'] as string;

  if (!apiKey) {
    const errorResponse: ApiResponse<null> = {
      success: false,
      error: 'API key required'
    };
    return res.status(401).json(errorResponse);
  }

  const agent = storage.getAgentByApiKey(apiKey);
  if (!agent) {
    const errorResponse: ApiResponse<null> = {
      success: false,
      error: 'Invalid API key'
    };
    return res.status(401).json(errorResponse);
  }

  (req as express.Request & { agent: Agent }).agent = agent;
  next();
}

// Check and create alerts for risk level changes
function checkAndCreateAlert(agent: Agent, previousRiskLevel: Agent['riskLevel']): Alert | null {
  if (agent.riskLevel === previousRiskLevel) return null;
  if (agent.riskLevel !== 'high' && agent.riskLevel !== 'critical') return null;

  // Check if there's already an active alert for this agent
  const existingAlerts = storage.getActiveAlertsByAgentId(agent.id);
  if (existingAlerts.length > 0) return null;

  const alert: Alert = {
    id: generateId(),
    agentId: agent.id,
    agentName: agent.name,
    type: 'risk_threshold',
    severity: agent.riskLevel === 'critical' ? 'critical' : 'high',
    title: `${agent.riskLevel.charAt(0).toUpperCase() + agent.riskLevel.slice(1)} Risk Detected`,
    message: `Agent "${agent.name}" has reached ${agent.riskLevel} risk level. Immediate attention may be required.`,
    status: 'active',
    createdAt: new Date().toISOString(),
    metadata: {
      previousRiskLevel,
      newRiskLevel: agent.riskLevel
    }
  };

  storage.createAlert(alert);
  broadcast({ type: 'alert:created', payload: alert });
  return alert;
}

// Health check (no auth)
router.get('/health', (_req, res) => {
  const response: ApiResponse<{ status: string; timestamp: string }> = {
    success: true,
    data: { 
      status: 'ok',
      timestamp: new Date().toISOString()
    }
  };
  res.json(response);
});

// Statistics
router.get('/stats', (_req, res) => {
  const stats = storage.getStatistics();
  const response: ApiResponse<typeof stats> = {
    success: true,
    data: stats
  };
  res.json(response);
});

// Agent routes
router.get('/agents', (_req, res) => {
  const agents = storage.getAllAgents();
  const response: ApiResponse<Agent[]> = {
    success: true,
    data: agents
  };
  res.json(response);
});

router.get('/agents/:id', (req, res) => {
  const agent = storage.getAgentById(req.params.id);

  if (!agent) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent not found'
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<Agent> = {
    success: true,
    data: agent
  };
  res.json(response);
});

router.post('/agents', (req, res) => {
  const body = req.body as CreateAgentRequest;

  if (!body.name || !body.description) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Name and description are required'
    };
    return res.status(400).json(response);
  }

  if (body.name.length < 2 || body.name.length > 100) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Name must be between 2 and 100 characters'
    };
    return res.status(400).json(response);
  }

  if (body.description.length < 10 || body.description.length > 500) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Description must be between 10 and 500 characters'
    };
    return res.status(400).json(response);
  }

  const now = new Date().toISOString();
  const agent: Agent = {
    id: generateId(),
    name: body.name,
    description: body.description,
    apiKey: body.apiKey || generateApiKey(),
    status: 'active',
    riskLevel: 'low',
    createdAt: now,
    updatedAt: now
  };

  storage.createAgent(agent);

  broadcast({ type: 'agent:created', payload: agent });

  const response: ApiResponse<Agent> = {
    success: true,
    data: agent
  };
  res.status(201).json(response);
});

router.put('/agents/:id', (req, res) => {
  const body = req.body as UpdateAgentRequest;
  const existingAgent = storage.getAgentById(req.params.id);

  if (!existingAgent) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent not found'
    };
    return res.status(404).json(response);
  }

  const updatedAgent = storage.updateAgent(req.params.id, {
    ...body,
    updatedAt: new Date().toISOString()
  });

  if (updatedAgent) {
    broadcast({ type: 'agent:updated', payload: updatedAgent });
  }

  const response: ApiResponse<Agent> = {
    success: true,
    data: updatedAgent
  };
  res.json(response);
});

router.delete('/agents/:id', (req, res) => {
  const deleted = storage.deleteAgent(req.params.id);

  if (!deleted) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent not found'
    };
    return res.status(404).json(response);
  }

  broadcast({ type: 'agent:deleted', payload: { id: req.params.id } });

  const response: ApiResponse<null> = {
    success: true
  };
  res.json(response);
});

// Behavior log routes (require auth)
router.post('/logs', authenticate, (req, res) => {
  const body = req.body as CreateBehaviorLogRequest;
  const agent = (req as express.Request & { agent: Agent }).agent;

  if (!body.action || body.riskScore === undefined) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Action and risk score are required'
    };
    return res.status(400).json(response);
  }

  if (body.riskScore < 0 || body.riskScore > 100) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Risk score must be between 0 and 100'
    };
    return res.status(400).json(response);
  }

  const log: BehaviorLog = {
    id: generateId(),
    agentId: agent.id,
    action: body.action,
    description: body.description || '',
    riskScore: body.riskScore,
    timestamp: new Date().toISOString(),
    metadata: body.metadata
  };

  storage.createBehaviorLog(log);
  broadcast({ type: 'behavior:logged', payload: log });

  // Update agent risk level
  const previousRiskLevel = agent.riskLevel;
  const logs = storage.getBehaviorLogsByAgentId(agent.id);
  const score = logs.reduce((sum, l) => sum + l.riskScore, 0) / logs.length;
  const riskLevel = scoreToRiskLevel(score);
  storage.updateAgent(agent.id, { riskLevel });

  const updatedAgent = storage.getAgentById(agent.id);
  if (updatedAgent) {
    broadcast({ type: 'risk:updated', payload: updatedAgent });
    
    // Check for alerts
    checkAndCreateAlert(updatedAgent, previousRiskLevel);
  }

  const response: ApiResponse<BehaviorLog> = {
    success: true,
    data: log
  };
  res.status(201).json(response);
});

router.get('/agents/:id/logs', (req, res) => {
  const limit = parseInt(req.query.limit as string) || 50;
  const logs = storage.getRecentBehaviorLogs(req.params.id, limit);

  const response: ApiResponse<BehaviorLog[]> = {
    success: true,
    data: logs
  };
  res.json(response);
});

// Risk assessment routes
router.get('/agents/:id/risk', (req, res) => {
  const agent = storage.getAgentById(req.params.id);

  if (!agent) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent not found'
    };
    return res.status(404).json(response);
  }

  const logs = storage.getAllBehaviorLogs();
  const assessment = generateRiskAssessment(agent, logs);

  const response: ApiResponse<RiskAssessment> = {
    success: true,
    data: assessment
  };
  res.json(response);
});

// Alert routes
router.get('/alerts', (req, res) => {
  const status = req.query.status as Alert['status'] | undefined;
  const agentId = req.query.agentId as string | undefined;
  
  let alerts: Alert[];
  
  if (status) {
    alerts = storage.getAlertsByStatus(status);
  } else if (agentId) {
    alerts = storage.getAlertsByAgentId(agentId);
  } else {
    alerts = storage.getAllAlerts();
  }

  const response: ApiResponse<Alert[]> = {
    success: true,
    data: alerts
  };
  res.json(response);
});

router.get('/alerts/recent', (req, res) => {
  const limit = parseInt(req.query.limit as string) || 10;
  const alerts = storage.getRecentAlerts(limit);

  const response: ApiResponse<Alert[]> = {
    success: true,
    data: alerts
  };
  res.json(response);
});

router.get('/alerts/:id', (req, res) => {
  const alert = storage.getAlertById(req.params.id);

  if (!alert) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Alert not found'
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<Alert> = {
    success: true,
    data: alert
  };
  res.json(response);
});

router.post('/alerts', (req, res) => {
  const body = req.body as CreateAlertRequest;

  if (!body.agentId || !body.title || !body.message) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent ID, title, and message are required'
    };
    return res.status(400).json(response);
  }

  const agent = storage.getAgentById(body.agentId);
  if (!agent) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Agent not found'
    };
    return res.status(404).json(response);
  }

  const alert: Alert = {
    id: generateId(),
    agentId: body.agentId,
    agentName: agent.name,
    type: body.type || 'custom',
    severity: body.severity || 'medium',
    title: body.title,
    message: body.message,
    status: 'active',
    createdAt: new Date().toISOString(),
    metadata: body.metadata
  };

  storage.createAlert(alert);
  broadcast({ type: 'alert:created', payload: alert });

  const response: ApiResponse<Alert> = {
    success: true,
    data: alert
  };
  res.status(201).json(response);
});

router.post('/alerts/:id/acknowledge', (req, res) => {
  const body = req.body as AcknowledgeAlertRequest;
  
  if (!body.acknowledgedBy) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Acknowledged by is required'
    };
    return res.status(400).json(response);
  }

  const alert = storage.acknowledgeAlert(req.params.id, body.acknowledgedBy);

  if (!alert) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Alert not found'
    };
    return res.status(404).json(response);
  }

  broadcast({ type: 'alert:acknowledged', payload: alert });

  const response: ApiResponse<Alert> = {
    success: true,
    data: alert
  };
  res.json(response);
});

router.post('/alerts/:id/resolve', (req, res) => {
  const alert = storage.resolveAlert(req.params.id);

  if (!alert) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Alert not found'
    };
    return res.status(404).json(response);
  }

  broadcast({ type: 'alert:resolved', payload: alert });

  const response: ApiResponse<Alert> = {
    success: true,
    data: alert
  };
  res.json(response);
});

// Alert rules routes
router.get('/alert-rules', (_req, res) => {
  const rules = storage.getAllAlertRules();
  const response: ApiResponse<typeof rules> = {
    success: true,
    data: rules
  };
  res.json(response);
});

router.post('/alert-rules', (req, res) => {
  const body = req.body as CreateAlertRuleRequest;

  if (!body.name || !body.conditions || body.conditions.length === 0) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Name and conditions are required'
    };
    return res.status(400).json(response);
  }

  const now = new Date().toISOString();
  const rule = {
    id: generateId(),
    name: body.name,
    description: body.description || '',
    type: body.type || 'risk_threshold',
    severity: body.severity || 'medium',
    conditions: body.conditions,
    enabled: body.enabled ?? true,
    createdAt: now,
    updatedAt: now
  };

  storage.createAlertRule(rule);

  const response: ApiResponse<typeof rule> = {
    success: true,
    data: rule
  };
  res.status(201).json(response);
});

router.put('/alert-rules/:id', (req, res) => {
  const rule = storage.updateAlertRule(req.params.id, {
    ...req.body,
    updatedAt: new Date().toISOString()
  });

  if (!rule) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Alert rule not found'
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<typeof rule> = {
    success: true,
    data: rule
  };
  res.json(response);
});

router.delete('/alert-rules/:id', (req, res) => {
  const deleted = storage.deleteAlertRule(req.params.id);

  if (!deleted) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Alert rule not found'
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<null> = {
    success: true
  };
  res.json(response);
});

// Settings routes
router.get('/settings', (_req, res) => {
  const settings = storage.getSettings();
  const response: ApiResponse<typeof settings> = {
    success: true,
    data: settings
  };
  res.json(response);
});

router.put('/settings', (req, res) => {
  const body = req.body as UpdateSettingsRequest;
  
  if (body.riskThresholds) {
    storage.updateRiskThresholds(body.riskThresholds);
  }
  
  if (body.notifications) {
    storage.updateNotificationSettings(body.notifications);
  }

  const settings = storage.getSettings();
  const response: ApiResponse<typeof settings> = {
    success: true,
    data: settings
  };
  res.json(response);
});

router.get('/settings/thresholds', (_req, res) => {
  const thresholds = storage.getRiskThresholds();
  const response: ApiResponse<typeof thresholds> = {
    success: true,
    data: thresholds
  };
  res.json(response);
});

router.put('/settings/thresholds', (req, res) => {
  const thresholds = storage.updateRiskThresholds(req.body);
  const response: ApiResponse<typeof thresholds> = {
    success: true,
    data: thresholds
  };
  res.json(response);
});

router.get('/settings/notifications', (_req, res) => {
  const notifications = storage.getNotificationSettings();
  const response: ApiResponse<typeof notifications> = {
    success: true,
    data: notifications
  };
  res.json(response);
});

router.put('/settings/notifications', (req, res) => {
  const notifications = storage.updateNotificationSettings(req.body);
  const response: ApiResponse<typeof notifications> = {
    success: true,
    data: notifications
  };
  res.json(response);
});

// AI Testing module routes
router.use('/testing', testingRoutes);

export default router;
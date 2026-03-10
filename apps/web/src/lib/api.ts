import type { 
  Agent, 
  BehaviorLog, 
  RiskAssessment, 
  Alert,
  AlertRule,
  AppSettings,
  ApiResponse, 
  CreateAgentRequest, 
  UpdateAgentRequest, 
  CreateBehaviorLogRequest,
  CreateAlertRequest,
  CreateAlertRuleRequest,
  UpdateSettingsRequest
} from '@autoguard-ai/shared';

const API_BASE = '/api';

async function fetchApi<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers
      }
    });
    return await response.json();
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

// Agent API
export async function getAgents(): Promise<ApiResponse<Agent[]>> {
  return fetchApi<Agent[]>('/agents');
}

export async function getAgent(id: string): Promise<ApiResponse<Agent>> {
  return fetchApi<Agent>(`/agents/${id}`);
}

export async function createAgent(data: CreateAgentRequest): Promise<ApiResponse<Agent>> {
  return fetchApi<Agent>('/agents', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateAgent(id: string, data: UpdateAgentRequest): Promise<ApiResponse<Agent>> {
  return fetchApi<Agent>(`/agents/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

export async function deleteAgent(id: string): Promise<ApiResponse<null>> {
  return fetchApi<null>(`/agents/${id}`, {
    method: 'DELETE'
  });
}

// Behavior logs API
export async function getAgentLogs(agentId: string, limit: number = 50): Promise<ApiResponse<BehaviorLog[]>> {
  return fetchApi<BehaviorLog[]>(`/agents/${agentId}/logs?limit=${limit}`);
}

export async function submitBehaviorLog(data: CreateBehaviorLogRequest, apiKey: string): Promise<ApiResponse<BehaviorLog>> {
  return fetchApi<BehaviorLog>('/logs', {
    method: 'POST',
    headers: { 'X-API-Key': apiKey },
    body: JSON.stringify(data)
  });
}

// Risk assessment API
export async function getAgentRisk(agentId: string): Promise<ApiResponse<RiskAssessment>> {
  return fetchApi<RiskAssessment>(`/agents/${agentId}/risk`);
}

// Alert API
export async function getAlerts(status?: Alert['status'], agentId?: string): Promise<ApiResponse<Alert[]>> {
  const params = new URLSearchParams();
  if (status) params.append('status', status);
  if (agentId) params.append('agentId', agentId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return fetchApi<Alert[]>(`/alerts${query}`);
}

export async function getRecentAlerts(limit: number = 10): Promise<ApiResponse<Alert[]>> {
  return fetchApi<Alert[]>(`/alerts/recent?limit=${limit}`);
}

export async function getAlert(id: string): Promise<ApiResponse<Alert>> {
  return fetchApi<Alert>(`/alerts/${id}`);
}

export async function createAlert(data: CreateAlertRequest): Promise<ApiResponse<Alert>> {
  return fetchApi<Alert>('/alerts', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function acknowledgeAlert(id: string, acknowledgedBy: string): Promise<ApiResponse<Alert>> {
  return fetchApi<Alert>(`/alerts/${id}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify({ acknowledgedBy })
  });
}

export async function resolveAlert(id: string): Promise<ApiResponse<Alert>> {
  return fetchApi<Alert>(`/alerts/${id}/resolve`, {
    method: 'POST'
  });
}

// Alert rules API
export async function getAlertRules(): Promise<ApiResponse<AlertRule[]>> {
  return fetchApi<AlertRule[]>('/alert-rules');
}

export async function createAlertRule(data: CreateAlertRuleRequest): Promise<ApiResponse<AlertRule>> {
  return fetchApi<AlertRule>('/alert-rules', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateAlertRule(id: string, data: Partial<AlertRule>): Promise<ApiResponse<AlertRule>> {
  return fetchApi<AlertRule>(`/alert-rules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

export async function deleteAlertRule(id: string): Promise<ApiResponse<null>> {
  return fetchApi<null>(`/alert-rules/${id}`, {
    method: 'DELETE'
  });
}

// Settings API
export async function getSettings(): Promise<ApiResponse<AppSettings>> {
  return fetchApi<AppSettings>('/settings');
}

export async function updateSettings(data: UpdateSettingsRequest): Promise<ApiResponse<AppSettings>> {
  return fetchApi<AppSettings>('/settings', {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

export async function getRiskThresholds(): Promise<ApiResponse<AppSettings['riskThresholds']>> {
  return fetchApi<AppSettings['riskThresholds']>('/settings/thresholds');
}

export async function updateRiskThresholds(thresholds: Partial<AppSettings['riskThresholds']>): Promise<ApiResponse<AppSettings['riskThresholds']>> {
  return fetchApi<AppSettings['riskThresholds']>('/settings/thresholds', {
    method: 'PUT',
    body: JSON.stringify(thresholds)
  });
}

export async function getNotificationSettings(): Promise<ApiResponse<AppSettings['notifications']>> {
  return fetchApi<AppSettings['notifications']>('/settings/notifications');
}

export async function updateNotificationSettings(settings: Partial<AppSettings['notifications']>): Promise<ApiResponse<AppSettings['notifications']>> {
  return fetchApi<AppSettings['notifications']>('/settings/notifications', {
    method: 'PUT',
    body: JSON.stringify(settings)
  });
}

// Statistics API
export async function getStatistics(): Promise<ApiResponse<{
  agents: { total: number; active: number; inactive: number };
  logs: { total: number; lastHour: number; lastDay: number };
  riskDistribution: { low: number; medium: number; high: number; critical: number };
  alerts: { active: number; acknowledged: number; resolved: number; total: number };
  behaviorTypes: Record<string, number>;
}>> {
  return fetchApi('/stats');
}

// Health check
export async function healthCheck(): Promise<ApiResponse<{ status: string; timestamp: string }>> {
  return fetchApi('/health');
}
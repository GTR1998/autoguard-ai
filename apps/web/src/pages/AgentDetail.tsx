import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Shield, Activity, AlertTriangle, CheckCircle, XCircle, Clock, 
  ArrowLeft, Trash2, Copy, Check, TrendingUp, PieChart, Calendar
} from 'lucide-react';
import { 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart as RechartsPie, Pie, Cell, AreaChart, Area
} from 'recharts';
import type { Agent, BehaviorLog, RiskAssessment, Alert, WSMessage } from '@autoguard-ai/shared';
import { getAgent, getAgentLogs, getAgentRisk, deleteAgent, getAlerts, acknowledgeAlert, resolveAlert } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';

function RiskBadge({ level }: { level: Agent['riskLevel'] }) {
  const colors = {
    low: 'bg-green-100 text-green-800',
    medium: 'bg-yellow-100 text-yellow-800',
    high: 'bg-orange-100 text-orange-800',
    critical: 'bg-red-100 text-red-800'
  };
  const icons = {
    low: CheckCircle,
    medium: AlertTriangle,
    high: AlertTriangle,
    critical: XCircle
  };
  const Icon = icons[level];

  return (
    <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-sm font-medium ${colors[level]}`}>
      <Icon className="h-4 w-4" />
      {level.charAt(0).toUpperCase() + level.slice(1)} Risk
    </span>
  );
}

function AlertCard({ alert, onAcknowledge, onResolve }: { 
  alert: Alert; 
  onAcknowledge: (id: string) => void;
  onResolve: (id: string) => void;
}) {
  const severityColors = {
    low: 'border-green-200 bg-green-50',
    medium: 'border-yellow-200 bg-yellow-50',
    high: 'border-orange-200 bg-orange-50',
    critical: 'border-red-200 bg-red-50'
  };

  return (
    <div className={`p-4 rounded-lg border ${severityColors[alert.severity]}`}>
      <div className="flex items-start justify-between">
        <div>
          <h4 className="font-semibold">{alert.title}</h4>
          <p className="text-sm text-muted-foreground mt-1">{alert.message}</p>
          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {new Date(alert.createdAt).toLocaleString()}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`px-2 py-1 rounded text-xs font-medium ${
            alert.status === 'active' ? 'bg-red-100 text-red-800' :
            alert.status === 'acknowledged' ? 'bg-yellow-100 text-yellow-800' :
            'bg-green-100 text-green-800'
          }`}>
            {alert.status}
          </span>
          {alert.status === 'active' && (
            <button
              onClick={() => onAcknowledge(alert.id)}
              className="text-xs text-primary hover:underline"
            >
              Acknowledge
            </button>
          )}
          {alert.status === 'acknowledged' && (
            <button
              onClick={() => onResolve(alert.id)}
              className="text-xs text-primary hover:underline"
            >
              Resolve
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function AgentDetail() {
  const { id } = useParams<{ id: string }>();
  const [agent, setAgent] = useState<Agent | null>(null);
  const [logs, setLogs] = useState<BehaviorLog[]>([]);
  const [risk, setRisk] = useState<RiskAssessment | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'logs' | 'alerts'>('overview');

  const handleMessage = useCallback((message: WSMessage) => {
    const payload = message.payload as { agentId?: string };
    if (message.type === 'behavior:logged' && payload.agentId === id) {
      setLogs(prev => [message.payload as BehaviorLog, ...prev].slice(0, 50));
    } else if (message.type === 'agent:updated' && (message.payload as Agent).id === id) {
      setAgent(message.payload as Agent);
    } else if (message.type === 'risk:updated' && (message.payload as Agent).id === id) {
      setAgent(message.payload as Agent);
    } else if (message.type === 'alert:created' && (message.payload as Alert).agentId === id) {
      setAlerts(prev => [message.payload as Alert, ...prev]);
    } else if (message.type === 'alert:acknowledged' && (message.payload as Alert).agentId === id) {
      setAlerts(prev => prev.map(a => a.id === (message.payload as Alert).id ? message.payload as Alert : a));
    } else if (message.type === 'alert:resolved' && (message.payload as Alert).agentId === id) {
      setAlerts(prev => prev.map(a => a.id === (message.payload as Alert).id ? message.payload as Alert : a));
    }
  }, [id]);

  const { subscribe } = useWebSocket(handleMessage);

  useEffect(() => {
    const unsubscribe = subscribe(handleMessage);
    return unsubscribe;
  }, [subscribe, handleMessage]);

  useEffect(() => {
    async function fetchData() {
      if (!id) return;

      const [agentResult, logsResult, riskResult, alertsResult] = await Promise.all([
        getAgent(id),
        getAgentLogs(id, 100),
        getAgentRisk(id),
        getAlerts(undefined, id)
      ]);

      if (agentResult.success && agentResult.data) {
        setAgent(agentResult.data);
      } else {
        setError(agentResult.error || 'Agent not found');
      }

      if (logsResult.success && logsResult.data) {
        setLogs(logsResult.data);
      }

      if (riskResult.success && riskResult.data) {
        setRisk(riskResult.data);
      }

      if (alertsResult.success && alertsResult.data) {
        setAlerts(alertsResult.data);
      }

      setLoading(false);
    }

    fetchData();
  }, [id]);

  async function handleDelete() {
    if (!id || !confirm('Are you sure you want to delete this agent?')) return;

    const result = await deleteAgent(id);
    if (result.success) {
      window.location.href = '/dashboard';
    }
  }

  async function handleAcknowledgeAlert(alertId: string) {
    const result = await acknowledgeAlert(alertId, 'admin');
    if (result.success && result.data) {
      setAlerts(prev => prev.map(a => a.id === alertId ? result.data! : a));
    }
  }

  async function handleResolveAlert(alertId: string) {
    const result = await resolveAlert(alertId);
    if (result.success && result.data) {
      setAlerts(prev => prev.map(a => a.id === alertId ? result.data! : a));
    }
  }

  function copyApiKey() {
    if (agent?.apiKey) {
      navigator.clipboard.writeText(agent.apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Activity className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="text-center py-20">
        <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <p className="text-destructive">{error || 'Agent not found'}</p>
        <Link to="/dashboard" className="text-primary hover:underline mt-4 inline-block">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  // Prepare chart data
  const riskTrendData = logs.slice(0, 20).reverse().map((log, index) => ({
    time: new Date(log.timestamp).toLocaleTimeString(),
    score: log.riskScore,
    index: index + 1
  }));

  const behaviorTypeData = logs.reduce((acc, log) => {
    acc[log.action] = (acc[log.action] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const pieData = Object.entries(behaviorTypeData)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const timelineData = logs.slice(0, 10).map(log => ({
    time: new Date(log.timestamp).toLocaleString(),
    action: log.action,
    score: log.riskScore
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/dashboard" className="btn btn-outline p-2">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="text-2xl font-bold">{agent.name}</h2>
            <p className="text-muted-foreground">{agent.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <RiskBadge level={agent.riskLevel} />
          <button onClick={handleDelete} className="btn btn-destructive">
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </button>
        </div>
      </div>

      {/* Agent info card */}
      <div className="card p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 rounded-lg">
              <Shield className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">API Key</p>
              <div className="flex items-center gap-2">
                <code className="font-mono text-sm bg-muted px-3 py-1.5 rounded">
                  {agent.apiKey}
                </code>
                <button onClick={copyApiKey} className="btn btn-outline p-1 h-8">
                  {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <div>
                <p className="font-medium">Created</p>
                <p>{new Date(agent.createdAt).toLocaleDateString()}</p>
              </div>
              <div>
                <p className="font-medium">Updated</p>
                <p>{new Date(agent.updatedAt).toLocaleDateString()}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b">
        <div className="flex gap-4">
          {(['overview', 'logs', 'alerts'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === 'alerts' && alerts.filter(a => a.status === 'active').length > 0 && (
                <span className="ml-2 px-1.5 py-0.5 text-xs bg-red-100 text-red-800 rounded-full">
                  {alerts.filter(a => a.status === 'active').length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'overview' && (
        <>
          {/* Risk Assessment */}
          {risk && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="card p-6">
                <h3 className="font-semibold mb-4">Risk Assessment</h3>
                <div className="flex items-center gap-4 mb-4">
                  <div className="text-4xl font-bold">{risk.overallRiskScore}</div>
                  <div>
                    <p className="text-sm text-muted-foreground">Overall Score</p>
                    <RiskBadge level={risk.riskLevel} />
                  </div>
                </div>
                <div className="space-y-3">
                  {risk.factors.map((factor, i) => (
                    <div key={i} className="flex items-center justify-between">
                      <span className="text-sm">{factor.name}</span>
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full transition-all"
                            style={{ width: `${factor.score}%` }}
                          />
                        </div>
                        <span className="text-sm text-muted-foreground w-8">{factor.score}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card p-6">
                <h3 className="font-semibold mb-4">Risk Factors</h3>
                <div className="space-y-3">
                  {risk.factors.map((factor, i) => (
                    <div key={i} className="p-3 bg-muted rounded-md">
                      <p className="font-medium text-sm">{factor.name}</p>
                      <p className="text-sm text-muted-foreground">{factor.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Risk Trend Chart */}
            <div className="card p-6">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-primary" />
                Risk Trend
              </h3>
              {riskTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={riskTrendData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Area 
                      type="monotone" 
                      dataKey="score" 
                      stroke="hsl(var(--primary))" 
                      fill="hsl(var(--primary) / 0.2)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                  No data yet
                </div>
              )}
            </div>

            {/* Behavior Type Distribution */}
            <div className="card p-6">
              <h3 className="font-semibold mb-4 flex items-center gap-2">
                <PieChart className="h-5 w-5 text-primary" />
                Behavior Distribution
              </h3>
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={250}>
                  <RechartsPie>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      dataKey="value"
                      label={({ name, value }) => `${name}: ${value}`}
                    >
                      {pieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={`hsl(${index * 60 + 200}, 70%, 50%)`} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </RechartsPie>
                </ResponsiveContainer>
              ) : (
                <div className="h-[250px] flex items-center justify-center text-muted-foreground">
                  No data yet
                </div>
              )}
            </div>
          </div>

          {/* Activity Timeline */}
          <div className="card p-6">
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              Recent Activity Timeline
            </h3>
            {timelineData.length > 0 ? (
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-muted" />
                <div className="space-y-4">
                  {timelineData.map((item, index) => (
                    <div key={index} className="relative pl-10">
                      <div className={`absolute left-2 w-4 h-4 rounded-full border-2 border-background ${
                        item.score >= 75 ? 'bg-red-500' :
                        item.score >= 50 ? 'bg-orange-500' :
                        item.score >= 25 ? 'bg-yellow-500' :
                        'bg-green-500'
                      }`} />
                      <div className="p-3 bg-muted rounded-md">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">{item.action}</p>
                            <p className="text-xs text-muted-foreground">{item.time}</p>
                          </div>
                          <span className={`px-2 py-1 rounded text-sm font-medium ${
                            item.score >= 75 ? 'bg-red-100 text-red-800' :
                            item.score >= 50 ? 'bg-orange-100 text-orange-800' :
                            item.score >= 25 ? 'bg-yellow-100 text-yellow-800' :
                            'bg-green-100 text-green-800'
                          }`}>
                            {item.score}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-[150px] flex items-center justify-center text-muted-foreground">
                No activity yet
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'logs' && (
        <div className="card">
          <div className="p-4 border-b flex items-center justify-between">
            <h3 className="font-semibold">Behavior Logs</h3>
            <span className="text-sm text-muted-foreground">{logs.length} entries</span>
          </div>
          {logs.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No behavior logs yet</p>
            </div>
          ) : (
            <div className="divide-y max-h-[500px] overflow-y-auto">
              {logs.map(log => (
                <div key={log.id} className="p-4 hover:bg-muted/50 transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <p className="font-medium">{log.action}</p>
                      <p className="text-sm text-muted-foreground">{log.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 rounded text-sm font-medium ${
                        log.riskScore >= 75 ? 'bg-red-100 text-red-800' :
                        log.riskScore >= 50 ? 'bg-orange-100 text-orange-800' :
                        log.riskScore >= 25 ? 'bg-yellow-100 text-yellow-800' :
                        'bg-green-100 text-green-800'
                      }`}>
                        {log.riskScore}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {new Date(log.timestamp).toLocaleString()}
                  </div>
                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <div className="mt-2 p-2 bg-muted rounded text-xs font-mono">
                      {JSON.stringify(log.metadata, null, 2)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-4">
          {alerts.length === 0 ? (
            <div className="card p-8 text-center text-muted-foreground">
              <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No alerts for this agent</p>
            </div>
          ) : (
            <div className="space-y-4">
              {alerts.map(alert => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  onAcknowledge={handleAcknowledgeAlert}
                  onResolve={handleResolveAlert}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default AgentDetail;
import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { 
  Shield, Activity, AlertTriangle, CheckCircle, XCircle, Clock, 
  ChevronRight, PlusCircle, Bell, Settings, TrendingUp, PieChart,
  Zap, AlertCircle, Wifi, WifiOff
} from 'lucide-react';
import { 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart as RechartsPie, Pie, Cell, BarChart, Bar
} from 'recharts';
import type { Agent, Alert, WSMessage } from '@autoguard-ai/shared';
import { getAgents, getRecentAlerts, getStatistics, healthCheck } from '../lib/api';
import { useWebSocket } from '../hooks/useWebSocket';

const COLORS = {
  low: '#22c55e',
  medium: '#eab308',
  high: '#f97316',
  critical: '#ef4444'
};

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
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${colors[level]}`}>
      <Icon className="h-3 w-3" />
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </span>
  );
}

function StatusBadge({ status }: { status: Agent['status'] }) {
  const colors = {
    active: 'bg-green-100 text-green-800',
    inactive: 'bg-gray-100 text-gray-800',
    warning: 'bg-yellow-100 text-yellow-800',
    error: 'bg-red-100 text-red-800'
  };

  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${colors[status]}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function AlertSeverityBadge({ severity }: { severity: Alert['severity'] }) {
  const colors = {
    low: 'bg-green-100 text-green-800 border-green-200',
    medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    high: 'bg-orange-100 text-orange-800 border-orange-200',
    critical: 'bg-red-100 text-red-800 border-red-200'
  };

  return (
    <span className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium border ${colors[severity]}`}>
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </span>
  );
}

interface ActivityItem {
  id: string;
  type: 'log' | 'alert' | 'agent';
  message: string;
  timestamp: string;
  agentName?: string;
}

function Dashboard() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [stats, setStats] = useState<{
    agents: { total: number; active: number; inactive: number };
    logs: { total: number; lastHour: number; lastDay: number };
    riskDistribution: { low: number; medium: number; high: number; critical: number };
    alerts: { active: number; acknowledged: number; resolved: number; total: number };
    behaviorTypes: Record<string, number>;
  } | null>(null);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [systemHealth, setSystemHealth] = useState<{ status: string; latency: number } | null>(null);

  const handleMessage = useCallback((message: WSMessage) => {
    if (message.type === 'agent:created') {
      setAgents(prev => [...prev, message.payload as Agent]);
      addActivity('agent', `New agent registered: ${(message.payload as Agent).name}`, (message.payload as Agent).name);
    } else if (message.type === 'agent:updated') {
      setAgents(prev => prev.map(a => a.id === (message.payload as Agent).id ? message.payload as Agent : a));
    } else if (message.type === 'agent:deleted') {
      setAgents(prev => prev.filter(a => a.id !== (message.payload as { id: string }).id));
    } else if (message.type === 'behavior:logged') {
      addActivity('log', `Behavior logged: ${(message.payload as any).action}`, (message.payload as any).agentId);
    } else if (message.type === 'alert:created') {
      const alert = message.payload as Alert;
      setAlerts(prev => [alert, ...prev].slice(0, 10));
      addActivity('alert', `Alert: ${alert.title}`, alert.agentName);
    }
  }, []);

  const addActivity = (type: ActivityItem['type'], message: string, agentName?: string) => {
    setActivities(prev => [{
      id: `${Date.now()}-${Math.random()}`,
      type,
      message,
      timestamp: new Date().toISOString(),
      agentName
    }, ...prev].slice(0, 20));
  };

  const { subscribe, isConnected } = useWebSocket(handleMessage);

  useEffect(() => {
    const unsubscribe = subscribe(handleMessage);
    return unsubscribe;
  }, [subscribe, handleMessage]);

  useEffect(() => {
    async function fetchData() {
      const startTime = Date.now();
      const [agentsResult, alertsResult, statsResult, healthResult] = await Promise.all([
        getAgents(),
        getRecentAlerts(10),
        getStatistics(),
        healthCheck()
      ]);

      if (agentsResult.success && agentsResult.data) {
        setAgents(agentsResult.data);
      } else {
        setError(agentsResult.error || 'Failed to fetch agents');
      }

      if (alertsResult.success && alertsResult.data) {
        setAlerts(alertsResult.data);
      }

      if (statsResult.success && statsResult.data) {
        setStats(statsResult.data);
      }

      if (healthResult.success && healthResult.data) {
        setSystemHealth({
          status: healthResult.data.status,
          latency: Date.now() - startTime
        });
      }

      setLoading(false);
    }
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Activity className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  const pieData = stats ? [
    { name: 'Low', value: stats.riskDistribution.low, color: COLORS.low },
    { name: 'Medium', value: stats.riskDistribution.medium, color: COLORS.medium },
    { name: 'High', value: stats.riskDistribution.high, color: COLORS.high },
    { name: 'Critical', value: stats.riskDistribution.critical, color: COLORS.critical }
  ].filter(d => d.value > 0) : [];

  const behaviorData = stats ? Object.entries(stats.behaviorTypes)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 5) : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">Dashboard</h2>
        <div className="flex items-center gap-2">
          <Link to="/settings" className="btn btn-outline">
            <Settings className="h-4 w-4 mr-2" />
            Settings
          </Link>
          <Link to="/register" className="btn btn-primary">
            <PlusCircle className="h-4 w-4 mr-2" />
            Register Agent
          </Link>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Shield className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total Agents</p>
              <p className="text-2xl font-bold">{stats?.agents.total || agents.length}</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <Activity className="h-5 w-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Active</p>
              <p className="text-2xl font-bold">{stats?.agents.active || agents.filter(a => a.status === 'active').length}</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-red-100 rounded-lg">
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">High Risk</p>
              <p className="text-2xl font-bold">{(stats?.riskDistribution.high || 0) + (stats?.riskDistribution.critical || 0) || agents.filter(a => a.riskLevel === 'high' || a.riskLevel === 'critical').length}</p>
            </div>
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-lg">
              <Bell className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Active Alerts</p>
              <p className="text-2xl font-bold">{stats?.alerts.active || alerts.filter(a => a.status === 'active').length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts and Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Risk Distribution Chart */}
        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <PieChart className="h-5 w-5 text-primary" />
            Risk Distribution
          </h3>
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <RechartsPie>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </RechartsPie>
            </ResponsiveContainer>
          ) : (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground">
              No agents registered
            </div>
          )}
        </div>

        {/* Behavior Types Chart */}
        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Top Behaviors
          </h3>
          {behaviorData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={behaviorData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground">
              No behavior data yet
            </div>
          )}
        </div>

        {/* Recent Alerts */}
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold flex items-center gap-2">
              <Bell className="h-5 w-5 text-primary" />
              Recent Alerts
            </h3>
            <Link to="/alerts" className="text-sm text-primary hover:underline">
              View all
            </Link>
          </div>
          {alerts.length > 0 ? (
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
              {alerts.slice(0, 5).map(alert => (
                <div key={alert.id} className="p-2 bg-muted rounded-md">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{alert.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{alert.agentName}</p>
                    </div>
                    <AlertSeverityBadge severity={alert.severity} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="h-[150px] flex items-center justify-center text-muted-foreground">
              No alerts
            </div>
          )}
        </div>
      </div>

      {/* System Health and Real-time Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Health */}
        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            System Health
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-muted rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                {isConnected ? (
                  <>
                    <Wifi className="h-5 w-5 text-green-500" />
                    <span className="font-medium text-green-600">Connected</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="h-5 w-5 text-gray-400" />
                    <span className="font-medium text-gray-500">Disconnected</span>
                  </>
                )}
              </div>
              <p className="text-sm text-muted-foreground">WebSocket Status</p>
            </div>
            <div className="p-4 bg-muted rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                {systemHealth?.status === 'ok' ? (
                  <>
                    <CheckCircle className="h-5 w-5 text-green-500" />
                    <span className="font-medium text-green-600">Healthy</span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-5 w-5 text-red-500" />
                    <span className="font-medium text-red-600">Unhealthy</span>
                  </>
                )}
              </div>
              <p className="text-sm text-muted-foreground">API Server</p>
            </div>
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-2xl font-bold">{systemHealth?.latency || 0}ms</p>
              <p className="text-sm text-muted-foreground">API Latency</p>
            </div>
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-2xl font-bold">{stats?.logs.lastHour || 0}</p>
              <p className="text-sm text-muted-foreground">Logs (last hour)</p>
            </div>
          </div>
        </div>

        {/* Real-time Activity Stream */}
        <div className="card p-6">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            <span>Real-time Activity</span>
            {isConnected && <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />}
          </h3>
          <div className="space-y-2 max-h-[200px] overflow-y-auto">
            {activities.length > 0 ? (
              activities.map(activity => (
                <div key={activity.id} className="flex items-center gap-3 p-2 bg-muted rounded-md">
                  <div className={`p-1 rounded ${
                    activity.type === 'alert' ? 'bg-red-100' :
                    activity.type === 'log' ? 'bg-blue-100' :
                    'bg-green-100'
                  }`}>
                    {activity.type === 'alert' ? (
                      <Bell className="h-3 w-3 text-red-600" />
                    ) : activity.type === 'log' ? (
                      <Activity className="h-3 w-3 text-blue-600" />
                    ) : (
                      <Shield className="h-3 w-3 text-green-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{activity.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(activity.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-[150px] flex items-center justify-center text-muted-foreground">
                Waiting for activity...
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Agent list */}
      <div className="card">
        <div className="p-4 border-b flex items-center justify-between">
          <h3 className="font-semibold">Monitored Agents</h3>
          <span className="text-sm text-muted-foreground">{agents.length} agents</span>
        </div>
        {agents.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No agents registered yet</p>
            <Link to="/register" className="text-primary hover:underline text-sm">
              Register your first agent
            </Link>
          </div>
        ) : (
          <div className="divide-y">
            {agents.map(agent => (
              <Link
                key={agent.id}
                to={`/agent/${agent.id}`}
                className="flex items-center justify-between p-4 hover:bg-accent transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <Shield className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">{agent.name}</p>
                    <p className="text-sm text-muted-foreground line-clamp-1">{agent.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={agent.status} />
                    <RiskBadge level={agent.riskLevel} />
                  </div>
                  <div className="flex items-center gap-1 text-sm text-muted-foreground">
                    <Clock className="h-4 w-4" />
                    {new Date(agent.updatedAt).toLocaleDateString()}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Dashboard;
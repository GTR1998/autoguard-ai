import type { RiskLevel, RiskFactor, RiskAssessment, Agent, BehaviorLog } from './types';

/**
 * Calculate overall risk score from behavior logs
 */
export function calculateRiskScore(logs: BehaviorLog[]): number {
  if (logs.length === 0) return 0;

  const totalScore = logs.reduce((sum, log) => sum + log.riskScore, 0);
  const avgScore = totalScore / logs.length;

  // Weight more recent logs more heavily (last 10 logs)
  const recentLogs = logs.slice(-10);
  const recentTotal = recentLogs.reduce((sum, log) => sum + log.riskScore, 0);
  const recentAvg = recentTotal / recentLogs.length;

  // Combine: 60% recent average, 40% overall average
  return Math.round(recentAvg * 0.6 + avgScore * 0.4);
}

/**
 * Convert risk score to risk level
 */
export function scoreToRiskLevel(score: number): RiskLevel {
  if (score < 25) return 'low';
  if (score < 50) return 'medium';
  if (score < 75) return 'high';
  return 'critical';
}

/**
 * Generate risk factors based on behavior logs
 */
export function generateRiskFactors(logs: BehaviorLog[]): RiskFactor[] {
  const factors: RiskFactor[] = [];

  // Frequency factor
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

  // High-risk actions
  const highRiskLogs = logs.filter(log => log.riskScore >= 75);
  factors.push({
    name: 'High-Risk Actions',
    score: highRiskLogs.length > 0 ? Math.min(highRiskLogs.length * 25, 100) : 0,
    weight: 0.3,
    description: `${highRiskLogs.length} high-risk actions detected`
  });

  // Consistency factor
  const scores = logs.map(log => log.riskScore);
  const variance = calculateVariance(scores);
  factors.push({
    name: 'Behavior Consistency',
    score: Math.min(variance, 100),
    weight: 0.25,
    description: variance > 50 ? 'Inconsistent behavior patterns' : 'Consistent behavior patterns'
  });

  // Escalation factor
  const sortedByTime = [...logs].sort((a, b) =>
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const recentScores = sortedByTime.slice(-5).map(log => log.riskScore);
  const trendScore = calculateTrend(recentScores);
  factors.push({
    name: 'Risk Trend',
    score: trendScore,
    weight: 0.25,
    description: trendScore > 0 ? 'Risk level increasing' : 'Risk level stable or decreasing'
  });

  return factors;
}

/**
 * Calculate variance of an array of numbers
 */
function calculateVariance(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / values.length);
}

/**
 * Calculate trend (positive = increasing, negative = decreasing)
 */
function calculateTrend(values: number[]): number {
  if (values.length < 2) return 0;
  let trend = 0;
  for (let i = 1; i < values.length; i++) {
    trend += values[i] - values[i - 1];
  }
  return Math.round(trend / (values.length - 1) * 10);
}

/**
 * Generate full risk assessment for an agent
 */
export function generateRiskAssessment(agent: Agent, logs: BehaviorLog[]): RiskAssessment {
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

/**
 * Generate unique ID
 */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Validate API key format
 */
export function isValidApiKey(apiKey: string): boolean {
  return /^ag-[a-zA-Z0-9]{32}$/.test(apiKey);
}

/**
 * Generate API key
 */
export function generateApiKey(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let key = 'ag-';
  for (let i = 0; i < 32; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
}
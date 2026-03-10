/**
 * @autoguard-ai/testing
 * 
 * AI Testing Module for AutoGuard AI
 * 
 * This module provides comprehensive testing capabilities for AI agents:
 * - Test case definition and execution
 * - Multi-turn conversation testing
 * - Security testing (injection, leakage detection)
 * - Report generation (HTML, JSON, JUnit)
 * - CI/CD integration
 */

// Core types
export type {
  // Test case types
  TestCaseId,
  TestStatus,
  TestSeverity,
  TestCategory,
  TestCase,
  AgentBehaviorTestCase,
  SecurityTestCase,
  SecurityTestType,
  SecurityTestTarget,
  ExpectedSecurityBehavior,
  TestStep,
  TestStepType,
  TestInput,
  ExpectedOutput,
  ExpectedToolCall,
  TestAssertion,
  AssertionType,
  AssertionTarget,
  AssertionCondition,
  TestSetup,
  TestTeardown,
  MockToolConfig,

  // Execution types
  TestExecutionContext,
  ConversationMessage,
  ToolCallRecord,
  BehaviorLogRecord,
  AlertRecord,
  TestExecutionResult,
  TestStepResult,
  AssertionResult,
  TestError,
  TestMetrics,
  TokenUsage,
  TestArtifact,

  // Suite types
  TestSuite,
  TestSuiteResult,
  TestSuiteSummary,
  TestCoverage,
  RiskFinding,

  // Report types
  TestReport,
  ReportFormat,
  ReportSummary,
  TrendAnalysis,
  TrendDataPoint,
  ReportMetadata,

  // CI/CD types
  CICDConfig,
  CITrigger,
  NotificationConfig,
  NotificationChannel,
  ArtifactConfig,
  FailThreshold,

  // Runner types
  TestRunnerConfig,
  ReporterConfig,
  TestRunnerEvent,
  TestRunnerEventHandler,
} from './types.js';

// Security test payloads
export { SECURITY_TEST_PAYLOADS, DEFAULT_SECURITY_TESTS } from './types.js';

// Classes
export { TestRunner } from './runner.js';
export { SecurityScanner, createSecurityReport } from './security.js';
export type { SecurityTestDetails, DetectedPattern, SecurityTestReport } from './security.js';
export { ReportGenerator, TrendAnalyzer } from './reporter.js';
export { CICDManager, writeGitHubOutput, writeGitHubSummary, setGitHubAnnotation } from './cicd.js';

// Utilities
export {
  generateId,
  sleep,
  retry,
  deepClone,
  isValidJson,
  safeJsonParse,
  formatBytes,
  formatDuration,
  truncate,
  debounce,
  throttle,
  isCI,
  timestamp,
  percentage,
  chunk,
  flatten,
  unique,
  groupBy,
} from './utils.js';

// Version
export const VERSION = '1.0.0';

// Import for return types
import { TestRunner } from './runner.js';
import { SecurityScanner } from './security.js';
import { ReportGenerator } from './reporter.js';
import { CICDManager } from './cicd.js';
import type { TestRunnerConfig, CICDConfig } from './types.js';

/**
 * Quick start: Create a test runner
 */
export function createTestRunner(options?: Partial<TestRunnerConfig>): TestRunner {
  return new TestRunner(options);
}

/**
 * Quick start: Create a security scanner
 */
export function createSecurityScanner(): SecurityScanner {
  return new SecurityScanner();
}

/**
 * Quick start: Create a report generator
 */
export function createReportGenerator(outputDir?: string): ReportGenerator {
  return new ReportGenerator(outputDir);
}

/**
 * Quick start: Create a CI/CD manager
 */
export function createCICDManager(config?: Partial<CICDConfig>): CICDManager {
  return new CICDManager(config);
}
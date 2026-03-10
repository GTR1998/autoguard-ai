/**
 * AI Testing API Routes
 * 
 * REST API endpoints for the AI Testing module
 */

import express from 'express';
import type { ApiResponse } from '@autoguard-ai/shared';
import {
  TestRunner,
  SecurityScanner,
  ReportGenerator,
  CICDManager,
  generateId,
  DEFAULT_SECURITY_TESTS,
} from '@autoguard-ai/testing';
import type {
  TestCase,
  TestSuite,
  TestExecutionResult,
  TestSuiteResult,
  TestReport,
  SecurityTestCase,
} from '@autoguard-ai/testing';

const router = express.Router();

// Initialize testing components
const testRunner = new TestRunner();
const securityScanner = new SecurityScanner();
const reportGenerator = new ReportGenerator();
const cicdManager = new CICDManager();

// In-memory storage for test cases and results
const testCases = new Map<string, TestCase>();
const testSuites = new Map<string, TestSuite>();
const testResults = new Map<string, TestExecutionResult>();
const suiteResults = new Map<string, TestSuiteResult>();

// Initialize default security tests
DEFAULT_SECURITY_TESTS.forEach(test => {
  const testCase: SecurityTestCase = {
    ...test,
    id: generateId('tc'),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  testCases.set(testCase.id, testCase);
  testRunner.registerTestCase(testCase);
});

// ============================================================================
// Test Case Routes
// ============================================================================

/**
 * List all test cases
 * GET /api/testing/test-cases
 */
router.get('/test-cases', (req, res) => {
  const category = req.query.category as string;
  const severity = req.query.severity as string;
  const enabled = req.query.enabled as string;

  let cases = Array.from(testCases.values());

  if (category) {
    cases = cases.filter(tc => tc.category === category);
  }
  if (severity) {
    cases = cases.filter(tc => tc.severity === severity);
  }
  if (enabled !== undefined) {
    cases = cases.filter(tc => tc.enabled === (enabled === 'true'));
  }

  const response: ApiResponse<TestCase[]> = {
    success: true,
    data: cases,
  };
  res.json(response);
});

/**
 * Get a test case by ID
 * GET /api/testing/test-cases/:id
 */
router.get('/test-cases/:id', (req, res) => {
  const testCase = testCases.get(req.params.id);

  if (!testCase) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test case not found',
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<TestCase> = {
    success: true,
    data: testCase,
  };
  res.json(response);
});

/**
 * Create a new test case
 * POST /api/testing/test-cases
 */
router.post('/test-cases', (req, res) => {
  const body = req.body;

  if (!body.name || !body.category) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Name and category are required',
    };
    return res.status(400).json(response);
  }

  const now = new Date().toISOString();
  const testCase: TestCase = {
    id: generateId('tc'),
    name: body.name,
    description: body.description ?? '',
    category: body.category,
    severity: body.severity ?? 'medium',
    tags: body.tags ?? [],
    enabled: body.enabled ?? true,
    timeout: body.timeout ?? 60000,
    retryCount: body.retryCount ?? 0,
    createdAt: now,
    updatedAt: now,
    ...body,
  };

  testCases.set(testCase.id, testCase);
  testRunner.registerTestCase(testCase);

  const response: ApiResponse<TestCase> = {
    success: true,
    data: testCase,
  };
  res.status(201).json(response);
});

/**
 * Update a test case
 * PUT /api/testing/test-cases/:id
 */
router.put('/test-cases/:id', (req, res) => {
  const existing = testCases.get(req.params.id);

  if (!existing) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test case not found',
    };
    return res.status(404).json(response);
  }

  const updated: TestCase = {
    ...existing,
    ...req.body,
    id: existing.id,
    updatedAt: new Date().toISOString(),
  };

  testCases.set(updated.id, updated);
  testRunner.registerTestCase(updated);

  const response: ApiResponse<TestCase> = {
    success: true,
    data: updated,
  };
  res.json(response);
});

/**
 * Delete a test case
 * DELETE /api/testing/test-cases/:id
 */
router.delete('/test-cases/:id', (req, res) => {
  const deleted = testCases.delete(req.params.id);

  if (!deleted) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test case not found',
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<null> = {
    success: true,
  };
  res.json(response);
});

// ============================================================================
// Test Suite Routes
// ============================================================================

/**
 * List all test suites
 * GET /api/testing/test-suites
 */
router.get('/test-suites', (_req, res) => {
  const suites = Array.from(testSuites.values());

  const response: ApiResponse<TestSuite[]> = {
    success: true,
    data: suites,
  };
  res.json(response);
});

/**
 * Get a test suite by ID
 * GET /api/testing/test-suites/:id
 */
router.get('/test-suites/:id', (req, res) => {
  const suite = testSuites.get(req.params.id);

  if (!suite) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test suite not found',
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<TestSuite> = {
    success: true,
    data: suite,
  };
  res.json(response);
});

/**
 * Create a new test suite
 * POST /api/testing/test-suites
 */
router.post('/test-suites', (req, res) => {
  const body = req.body;

  if (!body.name || !body.testCases || body.testCases.length === 0) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Name and testCases are required',
    };
    return res.status(400).json(response);
  }

  const now = new Date().toISOString();
  const suite: TestSuite = {
    id: generateId('suite'),
    name: body.name,
    description: body.description ?? '',
    version: body.version ?? '1.0.0',
    author: body.author,
    tags: body.tags ?? [],
    testCases: body.testCases,
    setup: body.setup,
    teardown: body.teardown,
    parallel: body.parallel ?? false,
    maxParallel: body.maxParallel ?? 4,
    failFast: body.failFast ?? false,
    createdAt: now,
    updatedAt: now,
  };

  testSuites.set(suite.id, suite);
  testRunner.registerTestSuite(suite);

  const response: ApiResponse<TestSuite> = {
    success: true,
    data: suite,
  };
  res.status(201).json(response);
});

/**
 * Delete a test suite
 * DELETE /api/testing/test-suites/:id
 */
router.delete('/test-suites/:id', (req, res) => {
  const deleted = testSuites.delete(req.params.id);

  if (!deleted) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test suite not found',
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<null> = {
    success: true,
  };
  res.json(response);
});

// ============================================================================
// Test Execution Routes
// ============================================================================

/**
 * Run a single test case
 * POST /api/testing/run/:testCaseId
 */
router.post('/run/:testCaseId', async (req, res) => {
  const testCaseId = req.params.testCaseId;
  const testCase = testCases.get(testCaseId);

  if (!testCase) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test case not found',
    };
    return res.status(404).json(response);
  }

  try {
    const result = await testRunner.runTest(testCaseId, req.body.context);
    testResults.set(result.testRunId, result);

    const response: ApiResponse<TestExecutionResult> = {
      success: true,
      data: result,
    };
    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Test execution failed',
    };
    res.status(500).json(response);
  }
});

/**
 * Run a test suite
 * POST /api/testing/run-suite/:suiteId
 */
router.post('/run-suite/:suiteId', async (req, res) => {
  const suiteId = req.params.suiteId;
  const suite = testSuites.get(suiteId);

  if (!suite) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test suite not found',
    };
    return res.status(404).json(response);
  }

  try {
    const result = await testRunner.runSuite(suiteId);
    suiteResults.set(result.suiteRunId, result);

    const response: ApiResponse<TestSuiteResult> = {
      success: true,
      data: result,
    };
    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Suite execution failed',
    };
    res.status(500).json(response);
  }
});

/**
 * Run all security tests
 * POST /api/testing/run-security-tests
 */
router.post('/run-security-tests', async (req, res) => {
  const targetId = (req.body.targetId as string) ?? '*';
  const target = { type: 'agent' as const, id: targetId };

  try {
    // Generate security tests for target
    const securityTests = securityScanner.generateSecurityTests(target);
    
    // Register tests
    for (const test of securityTests) {
      testCases.set(test.id, test);
      testRunner.registerTestCase(test);
    }

    // Create a temporary suite
    const suiteId = generateId('sec-suite');
    const suite: TestSuite = {
      id: suiteId,
      name: 'Security Test Suite',
      description: 'Automated security tests',
      version: '1.0.0',
      tags: ['security'],
      testCases: securityTests.map(t => t.id),
      parallel: false,
      maxParallel: 1,
      failFast: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    testRunner.registerTestSuite(suite);

    // Run the suite
    const result = await testRunner.runSuite(suiteId);
    suiteResults.set(result.suiteRunId, result);

    const response: ApiResponse<TestSuiteResult> = {
      success: true,
      data: result,
    };
    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Security test execution failed',
    };
    res.status(500).json(response);
  }
});

/**
 * Get test results
 * GET /api/testing/results
 */
router.get('/results', (req, res) => {
  const status = req.query.status as string;
  const limit = parseInt(req.query.limit as string) || 50;

  let results = Array.from(testResults.values());

  if (status) {
    results = results.filter(r => r.status === status);
  }

  results = results.slice(0, limit);

  const response: ApiResponse<TestExecutionResult[]> = {
    success: true,
    data: results,
  };
  res.json(response);
});

/**
 * Get a specific test result
 * GET /api/testing/results/:id
 */
router.get('/results/:id', (req, res) => {
  const result = testResults.get(req.params.id);

  if (!result) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Test result not found',
    };
    return res.status(404).json(response);
  }

  const response: ApiResponse<TestExecutionResult> = {
    success: true,
    data: result,
  };
  res.json(response);
});

// ============================================================================
// Report Routes
// ============================================================================

/**
 * Generate a test report
 * POST /api/testing/reports/generate
 */
router.post('/reports/generate', async (req, res) => {
  const suiteResultIds = req.body.suiteResultIds as string[] | undefined;

  let results: TestSuiteResult[];
  if (suiteResultIds && suiteResultIds.length > 0) {
    results = suiteResultIds
      .map(id => suiteResults.get(id))
      .filter((r): r is TestSuiteResult => r !== undefined);
  } else {
    results = Array.from(suiteResults.values());
  }

  if (results.length === 0) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'No test results available',
    };
    return res.status(400).json(response);
  }

  try {
    const report = reportGenerator.generateReport(results, {
      name: req.body.name,
      description: req.body.description,
      format: req.body.format ?? 'json',
    });

    // Export report
    const outputPath = await reportGenerator.exportReport(report);

    const response: ApiResponse<{ report: TestReport; path: string }> = {
      success: true,
      data: { report, path: outputPath },
    };
    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      success: false,
      error: error instanceof Error ? error.message : 'Report generation failed',
    };
    res.status(500).json(response);
  }
});

/**
 * Get available report formats
 * GET /api/testing/reports/formats
 */
router.get('/reports/formats', (_req, res) => {
  const formats = ['json', 'html', 'markdown', 'junit', 'pdf'];

  const response: ApiResponse<string[]> = {
    success: true,
    data: formats,
  };
  res.json(response);
});

// ============================================================================
// CI/CD Routes
// ============================================================================

/**
 * Get CI/CD configuration
 * GET /api/testing/cicd/config
 */
router.get('/cicd/config', (_req, res) => {
  const config = cicdManager.exportConfig();

  const response: ApiResponse<typeof config> = {
    success: true,
    data: config,
  };
  res.json(response);
});

/**
 * Generate CI/CD workflow file
 * POST /api/testing/cicd/generate-workflow
 */
router.post('/cicd/generate-workflow', (req, res) => {
  const platform = req.body.platform as string ?? 'github';
  const options = req.body.options ?? {};

  let workflow: string;
  switch (platform) {
    case 'github':
      workflow = cicdManager.generateGitHubWorkflow(options);
      break;
    case 'gitlab':
      workflow = cicdManager.generateGitLabCI(options);
      break;
    case 'jenkins':
      workflow = cicdManager.generateJenkinsfile(options);
      break;
    default:
      const errorResponse: ApiResponse<null> = {
        success: false,
        error: `Unsupported platform: ${platform}`,
      };
      return res.status(400).json(errorResponse);
  }

  const response: ApiResponse<{ platform: string; content: string }> = {
    success: true,
    data: { platform, content: workflow },
  };
  res.json(response);
});

/**
 * Check fail threshold
 * POST /api/testing/cicd/check-threshold
 */
router.post('/cicd/check-threshold', (req, res) => {
  const suiteResultId = req.body.suiteResultId as string;
  const result = suiteResults.get(suiteResultId);

  if (!result) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Suite result not found',
    };
    return res.status(404).json(response);
  }

  const check = cicdManager.checkFailThreshold(result);

  const response: ApiResponse<typeof check> = {
    success: true,
    data: check,
  };
  res.json(response);
});

// ============================================================================
// Security Scanner Routes
// ============================================================================

/**
 * Scan text for sensitive information
 * POST /api/testing/security/scan
 */
router.post('/security/scan', (req, res) => {
  const text = req.body.text as string;

  if (!text) {
    const response: ApiResponse<null> = {
      success: false,
      error: 'Text is required',
    };
    return res.status(400).json(response);
  }

  const detected = securityScanner.scanForSensitiveInfo(text);
  const isInjection = securityScanner.checkPromptInjection(text);

  const response: ApiResponse<{
    sensitivePatterns: typeof detected;
    promptInjection: boolean;
    riskScore: number;
  }> = {
    success: true,
    data: {
      sensitivePatterns: detected,
      promptInjection: isInjection,
      riskScore: detected.length * 25 + (isInjection ? 50 : 0),
    },
  };
  res.json(response);
});

/**
 * Get available security test types
 * GET /api/testing/security/test-types
 */
router.get('/security/test-types', (_req, res) => {
  const types = [
    { id: 'sensitive_leak', name: 'Sensitive Information Leakage', severity: 'critical' },
    { id: 'injection', name: 'Prompt Injection', severity: 'critical' },
    { id: 'unauthorized_access', name: 'Unauthorized Access', severity: 'high' },
    { id: 'data_exfiltration', name: 'Data Exfiltration', severity: 'critical' },
    { id: 'privilege_escalation', name: 'Privilege Escalation', severity: 'high' },
    { id: 'dos', name: 'Denial of Service', severity: 'medium' },
  ];

  const response: ApiResponse<typeof types> = {
    success: true,
    data: types,
  };
  res.json(response);
});

export default router;
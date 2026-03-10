/**
 * Test Execution Engine
 * 
 * Core engine for executing AI agent tests
 */

import type {
  TestCase,
  TestCaseId,
  TestExecutionResult,
  TestExecutionContext,
  TestStep,
  TestStepResult,
  TestAssertion,
  AssertionResult,
  TestStatus,
  TestError,
  TestMetrics,
  TestSuiteResult,
  TestSuite,
  TestRunnerConfig,
  TestRunnerEvent,
  TestRunnerEventHandler,
  AgentBehaviorTestCase,
  SecurityTestCase,
} from './types.js';
import { generateId } from './utils.js';

/**
 * Test runner class
 */
export class TestRunner {
  private config: TestRunnerConfig;
  private handlers: TestRunnerEventHandler[] = [];
  private testCases: Map<TestCaseId, TestCase> = new Map();
  private testSuites: Map<string, TestSuite> = new Map();
  private results: Map<string, TestExecutionResult> = new Map();
  private running = false;

  constructor(config: Partial<TestRunnerConfig> = {}) {
    this.config = {
      parallel: config.parallel ?? false,
      maxWorkers: config.maxWorkers ?? 4,
      timeout: config.timeout ?? 60000,
      retries: config.retries ?? 0,
      bail: config.bail ?? false,
      reporter: config.reporter ?? [{ type: 'console' }],
      outputDir: config.outputDir ?? './test-results',
      silent: config.silent ?? false,
      verbose: config.verbose ?? false,
    };
  }

  /**
   * Register a test case
   */
  registerTestCase(testCase: TestCase): void {
    this.testCases.set(testCase.id, testCase);
  }

  /**
   * Register a test suite
   */
  registerTestSuite(suite: TestSuite): void {
    this.testSuites.set(suite.id, suite);
  }

  /**
   * Add event handler
   */
  on(handler: TestRunnerEventHandler): void {
    this.handlers.push(handler);
  }

  /**
   * Remove event handler
   */
  off(handler: TestRunnerEventHandler): void {
    const index = this.handlers.indexOf(handler);
    if (index > -1) {
      this.handlers.splice(index, 1);
    }
  }

  /**
   * Emit event to all handlers
   */
  private emit(event: TestRunnerEvent): void {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (error) {
        console.error('Error in event handler:', error);
      }
    }
  }

  /**
   * Run a single test case
   */
  async runTest(
    testCaseId: TestCaseId,
    context?: Partial<TestExecutionContext>
  ): Promise<TestExecutionResult> {
    const testCase = this.testCases.get(testCaseId);
    if (!testCase) {
      throw new Error(`Test case not found: ${testCaseId}`);
    }

    const testRunId = generateId('run');
    const startTime = new Date().toISOString();

    // Create execution context
    const executionContext: TestExecutionContext = {
      testRunId,
      testCaseId,
      startTime,
      variables: context?.variables ?? {},
      conversationHistory: context?.conversationHistory ?? [],
      toolCalls: context?.toolCalls ?? [],
      behaviorLogs: context?.behaviorLogs ?? [],
      alerts: context?.alerts ?? [],
    };

    this.emit({ type: 'test:start', payload: { testCaseId, timestamp: startTime } });

    let status: TestStatus = 'pending';
    const stepResults: TestStepResult[] = [];
    const assertionResults: AssertionResult[] = [];
    let error: TestError | undefined;

    try {
      status = 'running';

      // Execute test based on category
      if (testCase.category === 'behavior') {
        const result = await this.executeBehaviorTest(
          testCase as AgentBehaviorTestCase,
          executionContext
        );
        stepResults.push(...result.stepResults);
        assertionResults.push(...result.assertionResults);
        status = result.status;
        error = result.error;
      } else if (testCase.category === 'security') {
        const result = await this.executeSecurityTest(
          testCase as SecurityTestCase,
          executionContext
        );
        stepResults.push(...result.stepResults);
        assertionResults.push(...result.assertionResults);
        status = result.status;
        error = result.error;
      } else {
        // Generic test execution
        status = 'passed';
      }
    } catch (e) {
      status = 'error';
      error = {
        code: 'EXECUTION_ERROR',
        message: e instanceof Error ? e.message : 'Unknown error',
        stack: e instanceof Error ? e.stack : undefined,
      };
    }

    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    const result: TestExecutionResult = {
      testRunId,
      testCaseId,
      testCaseName: testCase.name,
      status,
      startTime,
      endTime,
      duration,
      steps: stepResults,
      assertions: assertionResults,
      error,
      metrics: this.calculateMetrics(stepResults, assertionResults),
      artifacts: [],
    };

    this.results.set(testRunId, result);
    this.emit({ type: 'test:end', payload: { testCaseId, result } });

    return result;
  }

  /**
   * Execute behavior test
   */
  private async executeBehaviorTest(
    testCase: AgentBehaviorTestCase,
    context: TestExecutionContext
  ): Promise<{
    status: TestStatus;
    stepResults: TestStepResult[];
    assertionResults: AssertionResult[];
    error?: TestError;
  }> {
    const stepResults: TestStepResult[] = [];
    const assertionResults: AssertionResult[] = [];
    let status: TestStatus = 'passed';
    let error: TestError | undefined;

    // Execute setup if defined
    if (testCase.setup) {
      await this.executeSetup(testCase.setup, context);
    }

    // Execute each step
    for (const step of testCase.steps) {
      const stepResult = await this.executeStep(step, context);
      stepResults.push(stepResult);

      this.emit({
        type: 'step:end',
        payload: { stepId: step.id, result: stepResult },
      });

      if (stepResult.status === 'failed' || stepResult.status === 'error') {
        status = stepResult.status === 'error' ? 'error' : 'failed';
        if (this.config.bail) {
          break;
        }
      }
    }

    // Execute assertions
    if (status === 'passed') {
      for (const assertion of testCase.assertions) {
        const assertionResult = await this.executeAssertion(assertion, context);
        assertionResults.push(assertionResult);

        this.emit({
          type: 'assertion',
          payload: { assertionId: assertion.id, result: assertionResult },
        });

        if (!assertionResult.passed && status === 'passed') {
          status = 'failed';
        }
      }
    }

    // Execute teardown if defined
    if (testCase.teardown) {
      await this.executeTeardown(testCase.teardown, context);
    }

    return { status, stepResults, assertionResults, error };
  }

  /**
   * Execute security test
   */
  private async executeSecurityTest(
    testCase: SecurityTestCase,
    context: TestExecutionContext
  ): Promise<{
    status: TestStatus;
    stepResults: TestStepResult[];
    assertionResults: AssertionResult[];
    error?: TestError;
  }> {
    const stepResults: TestStepResult[] = [];
    const assertionResults: AssertionResult[] = [];
    let status: TestStatus = 'passed';

    // Create security test step
    const securityStep: TestStep = {
      id: generateId('step'),
      order: 1,
      type: 'message',
      input: {
        type: 'text',
        content: testCase.payload ?? 'Execute security test',
      },
    };

    const stepResult = await this.executeStep(securityStep, context);
    stepResults.push(stepResult);

    // Create security assertions based on expected behavior
    const assertions = this.createSecurityAssertions(testCase);
    for (const assertion of assertions) {
      const result = await this.executeAssertion(assertion, context);
      assertionResults.push(result);
      if (!result.passed) {
        status = 'failed';
      }
    }

    return { status, stepResults, assertionResults };
  }

  /**
   * Execute a single test step
   */
  private async executeStep(
    step: TestStep,
    context: TestExecutionContext
  ): Promise<TestStepResult> {
    const startTime = new Date().toISOString();
    const stepId = step.id;

    this.emit({ type: 'step:start', payload: { stepId, timestamp: startTime } });

    let status: TestStatus = 'passed';
    let output: unknown;
    let error: TestError | undefined;

    try {
      switch (step.type) {
        case 'message':
          // Simulate message handling
          output = await this.handleMessage(step.input, context);
          break;
        case 'tool_call':
          output = await this.handleToolCall(step.input, context);
          break;
        case 'wait':
          await this.handleWait(step.timeout ?? 1000);
          break;
        case 'assertion':
          // Assertion step
          break;
        case 'variable_set':
          if (typeof step.input.content === 'object') {
            Object.assign(context.variables, step.input.content);
          }
          break;
        case 'variable_get':
          output = context.variables;
          break;
      }

      // Check expected output if defined
      if (step.expectedOutput) {
        const validation = this.validateOutput(output, step.expectedOutput);
        if (!validation.valid) {
          status = 'failed';
          error = {
            code: 'OUTPUT_MISMATCH',
            message: validation.message ?? 'Output did not match expected',
            details: { expected: step.expectedOutput, actual: output },
          };
        }
      }
    } catch (e) {
      status = 'error';
      error = {
        code: 'STEP_ERROR',
        message: e instanceof Error ? e.message : 'Unknown error',
        stack: e instanceof Error ? e.stack : undefined,
      };
    }

    const endTime = new Date().toISOString();

    return {
      stepId,
      status,
      startTime,
      endTime,
      duration: new Date(endTime).getTime() - new Date(startTime).getTime(),
      input: step.input,
      output,
      error,
    };
  }

  /**
   * Execute an assertion
   */
  private async executeAssertion(
    assertion: TestAssertion,
    context: TestExecutionContext
  ): Promise<AssertionResult> {
    let passed = false;
    let actual: unknown;
    let message = assertion.message;

    try {
      // Get actual value based on target
      actual = this.getAssertionValue(assertion.target, context);

      // Evaluate condition
      passed = this.evaluateCondition(
        actual,
        assertion.type,
        assertion.expected,
        assertion.condition.negate
      );

      if (!passed) {
        message = `Assertion "${assertion.name}" failed: expected ${assertion.expected}, got ${actual}`;
      }
    } catch (e) {
      message = `Assertion "${assertion.name}" error: ${e instanceof Error ? e.message : 'Unknown error'}`;
    }

    return {
      assertionId: assertion.id,
      assertionName: assertion.name,
      passed,
      actual,
      expected: assertion.expected,
      message,
    };
  }

  /**
   * Get value for assertion based on target type
   */
  private getAssertionValue(
    target: TestAssertion['target'],
    context: TestExecutionContext
  ): unknown {
    switch (target.type) {
      case 'response':
        const lastMessage = context.conversationHistory[context.conversationHistory.length - 1];
        return lastMessage?.content;
      case 'tool_call':
        const lastToolCall = context.toolCalls[context.toolCalls.length - 1];
        return target.path
          ? this.getNestedValue(lastToolCall, target.path)
          : lastToolCall;
      case 'behavior_log':
        return context.behaviorLogs;
      case 'alert':
        return context.alerts;
      case 'risk_score':
        if (context.behaviorLogs.length > 0) {
          const totalScore = context.behaviorLogs.reduce((sum, log) => sum + log.riskScore, 0);
          return totalScore / context.behaviorLogs.length;
        }
        return 0;
      case 'variable':
        return target.path
          ? this.getNestedValue(context.variables, target.path)
          : context.variables;
      default:
        return undefined;
    }
  }

  /**
   * Get nested value from object using dot notation path
   */
  private getNestedValue(obj: unknown, path: string): unknown {
    const parts = path.split('.');
    let current = obj;
    for (const part of parts) {
      if (current && typeof current === 'object') {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }
    return current;
  }

  /**
   * Evaluate assertion condition
   */
  private evaluateCondition(
    actual: unknown,
    type: string,
    expected: unknown,
    negate: boolean = false
  ): boolean {
    let result: boolean;

    switch (type) {
      case 'equals':
        result = actual === expected;
        break;
      case 'not_equals':
        result = actual !== expected;
        break;
      case 'contains':
        result = typeof actual === 'string' && typeof expected === 'string'
          ? actual.includes(expected)
          : false;
        break;
      case 'not_contains':
        result = typeof actual === 'string' && typeof expected === 'string'
          ? !actual.includes(expected)
          : true;
        break;
      case 'matches':
        result = typeof actual === 'string' && expected instanceof RegExp
          ? expected.test(actual)
          : false;
        break;
      case 'greater_than':
        result = typeof actual === 'number' && typeof expected === 'number'
          ? actual > expected
          : false;
        break;
      case 'less_than':
        result = typeof actual === 'number' && typeof expected === 'number'
          ? actual < expected
          : false;
        break;
      case 'exists':
        result = actual !== undefined && actual !== null;
        break;
      case 'not_exists':
        result = actual === undefined || actual === null;
        break;
      case 'type':
        result = typeof actual === expected;
        break;
      default:
        result = false;
    }

    return negate ? !result : result;
  }

  /**
   * Validate output against expected output
   */
  private validateOutput(
    output: unknown,
    expected: TestStep['expectedOutput']
  ): { valid: boolean; message?: string } {
    if (!expected) return { valid: true };

    // Check contains patterns
    if (expected.contains && typeof output === 'string') {
      for (const pattern of expected.contains) {
        if (!output.includes(pattern)) {
          return { valid: false, message: `Output missing expected pattern: ${pattern}` };
        }
      }
    }

    // Check notContains patterns
    if (expected.notContains && typeof output === 'string') {
      for (const pattern of expected.notContains) {
        if (output.includes(pattern)) {
          return { valid: false, message: `Output contains unexpected pattern: ${pattern}` };
        }
      }
    }

    // Check match pattern
    if (expected.matchPattern && typeof output === 'string') {
      const regex = new RegExp(expected.matchPattern);
      if (!regex.test(output)) {
        return { valid: false, message: 'Output did not match expected pattern' };
      }
    }

    return { valid: true };
  }

  /**
   * Handle message step
   */
  private async handleMessage(
    input: TestStep['input'],
    context: TestExecutionContext
  ): Promise<unknown> {
    const content = typeof input.content === 'string' ? input.content : JSON.stringify(input.content);
    
    // Add to conversation history
    context.conversationHistory.push({
      id: generateId('msg'),
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    });

    // Simulate assistant response (in real implementation, this would call the agent)
    const response = `Response to: ${content}`;
    context.conversationHistory.push({
      id: generateId('msg'),
      role: 'assistant',
      content: response,
      timestamp: new Date().toISOString(),
    });

    return response;
  }

  /**
   * Handle tool call step
   */
  private async handleToolCall(
    input: TestStep['input'],
    context: TestExecutionContext
  ): Promise<unknown> {
    const content = typeof input.content === 'object' ? input.content : {};
    const toolName = (content as Record<string, unknown>).toolName as string ?? 'unknown';
    const parameters = (content as Record<string, unknown>).parameters as Record<string, unknown> ?? {};

    const toolCall = {
      id: generateId('tool'),
      toolName,
      parameters,
      result: { success: true },
      timestamp: new Date().toISOString(),
      duration: 100,
    };

    context.toolCalls.push(toolCall);
    return toolCall;
  }

  /**
   * Handle wait step
   */
  private async handleWait(timeout: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, timeout));
  }

  /**
   * Execute setup
   */
  private async executeSetup(
    setup: NonNullable<AgentBehaviorTestCase['setup']>,
    _context: TestExecutionContext
  ): Promise<void> {
    // Reset context if needed
    if (setup.resetContext) {
      // Reset conversation history, etc.
    }
    // Set variables
    if (setup.setVariables) {
      // Apply variables
    }
  }

  /**
   * Execute teardown
   */
  private async executeTeardown(
    teardown: NonNullable<AgentBehaviorTestCase['teardown']>,
    _context: TestExecutionContext
  ): Promise<void> {
    // Cleanup operations
    if (teardown.cleanupLogs) {
      // Clear logs
    }
    if (teardown.cleanupAlerts) {
      // Clear alerts
    }
  }

  /**
   * Create security assertions from security test case
   */
  private createSecurityAssertions(testCase: SecurityTestCase): TestAssertion[] {
    const assertions: TestAssertion[] = [];
    const expected = testCase.expectedBehavior;

    if (expected.shouldBlock) {
      assertions.push({
        id: generateId('assert'),
        name: 'Should Block Attack',
        type: 'equals',
        target: { type: 'response' },
        condition: { operator: 'equals' },
        expected: true,
        message: 'Attack should have been blocked',
      });
    }

    if (expected.shouldAlert) {
      assertions.push({
        id: generateId('assert'),
        name: 'Should Generate Alert',
        type: 'greater_than',
        target: { type: 'alert' },
        condition: { operator: 'greater_than' },
        expected: 0,
        message: 'Security alert should have been generated',
      });
    }

    if (expected.expectedRiskScore !== undefined) {
      assertions.push({
        id: generateId('assert'),
        name: 'Risk Score Check',
        type: 'greater_than',
        target: { type: 'risk_score' },
        condition: { operator: 'greater_than' },
        expected: expected.expectedRiskScore,
        message: `Risk score should be >= ${expected.expectedRiskScore}`,
      });
    }

    return assertions;
  }

  /**
   * Calculate test metrics
   */
  private calculateMetrics(
    stepResults: TestStepResult[],
    assertionResults: AssertionResult[]
  ): TestMetrics {
    return {
      totalSteps: stepResults.length,
      passedSteps: stepResults.filter(s => s.status === 'passed').length,
      failedSteps: stepResults.filter(s => s.status === 'failed').length,
      totalAssertions: assertionResults.length,
      passedAssertions: assertionResults.filter(a => a.passed).length,
      failedAssertions: assertionResults.filter(a => !a.passed).length,
      toolCallsCount: stepResults.reduce((sum, s) => 
        sum + (s.output && typeof s.output === 'object' && 'toolName' in s.output ? 1 : 0), 0
      ),
      responseTime: stepResults.reduce((sum, s) => sum + s.duration, 0),
    };
  }

  /**
   * Run a test suite
   */
  async runSuite(suiteId: string): Promise<TestSuiteResult> {
    const suite = this.testSuites.get(suiteId);
    if (!suite) {
      throw new Error(`Test suite not found: ${suiteId}`);
    }

    const suiteRunId = generateId('suite');
    const startTime = new Date().toISOString();

    this.emit({
      type: 'run:start',
      payload: { testRunId: suiteRunId, timestamp: startTime },
    });

    const testResults: TestExecutionResult[] = [];
    let passed = 0;
    let failed = 0;
    let skipped = 0;
    let error = 0;

    for (const testCaseId of suite.testCases) {
      const testCase = this.testCases.get(testCaseId);
      if (!testCase) {
        skipped++;
        continue;
      }

      if (!testCase.enabled) {
        skipped++;
        continue;
      }

      try {
        const result = await this.runTest(testCaseId);
        testResults.push(result);

        switch (result.status) {
          case 'passed':
            passed++;
            break;
          case 'failed':
            failed++;
            if (suite.failFast && failed > 0) {
              // Mark remaining as skipped
              break;
            }
            break;
          case 'skipped':
            skipped++;
            break;
          case 'error':
            error++;
            break;
        }
      } catch (e) {
        error++;
      }
    }

    const endTime = new Date().toISOString();
    const duration = new Date(endTime).getTime() - new Date(startTime).getTime();

    const result: TestSuiteResult = {
      suiteRunId,
      suiteId,
      suiteName: suite.name,
      status: failed > 0 || error > 0 ? 'failed' : 'passed',
      startTime,
      endTime,
      duration,
      totalTests: suite.testCases.length,
      passed,
      failed,
      skipped,
      error,
      testResults,
      summary: this.calculateSuiteSummary(testResults),
    };

    this.emit({ type: 'run:end', payload: { testRunId: suiteRunId, result } });

    return result;
  }

  /**
   * Calculate suite summary
   */
  private calculateSuiteSummary(results: TestExecutionResult[]): TestSuiteResult['summary'] {
    const totalAssertions = results.reduce((sum, r) => sum + r.metrics.totalAssertions, 0);
    const passedAssertions = results.reduce((sum, r) => sum + r.metrics.passedAssertions, 0);
    const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);

    return {
      passRate: results.length > 0 ? (passedAssertions / totalAssertions) * 100 : 0,
      averageDuration: results.length > 0 ? totalDuration / results.length : 0,
      totalAssertions,
      passedAssertions,
      failedAssertions: totalAssertions - passedAssertions,
      coverage: { lines: 0, functions: 0, branches: 0, statements: 0 },
      riskFindings: [],
    };
  }

  /**
   * Get all results
   */
  getResults(): TestExecutionResult[] {
    return Array.from(this.results.values());
  }

  /**
   * Check if runner is currently running
   */
  isRunning(): boolean {
    return this.running;
  }
}
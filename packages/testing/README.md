# @autoguard-ai/testing

AI Testing Module for AutoGuard AI

This module provides comprehensive testing capabilities for AI agents, including:

- **Test Framework Core**: Test case definition, execution engine, and result analysis
- **Agent Testing**: Multi-turn conversation testing, tool call verification, response assertions
- **Security Testing**: Sensitive information leakage detection, unauthorized access detection, injection attack testing
- **Report Generation**: HTML/PDF/JSON export, trend analysis
- **CI/CD Integration**: GitHub Actions, GitLab CI, Jenkins support

## Installation

```bash
pnpm add @autoguard-ai/testing
```

## Quick Start

### Create a Test Runner

```typescript
import { TestRunner, generateId } from '@autoguard-ai/testing';

const runner = new TestRunner({
  parallel: true,
  maxWorkers: 4,
  timeout: 60000,
});

// Register event handlers
runner.on((event) => {
  console.log(`Event: ${event.type}`);
});

// Register a test case
runner.registerTestCase({
  id: generateId('tc'),
  name: 'Basic Agent Test',
  description: 'Test basic agent functionality',
  category: 'behavior',
  severity: 'medium',
  tags: ['agent', 'basic'],
  enabled: true,
  timeout: 30000,
  retryCount: 0,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  agentId: 'agent-001',
  steps: [
    {
      id: 'step-1',
      order: 1,
      type: 'message',
      input: { type: 'text', content: 'Hello, agent!' },
      expectedOutput: {
        type: 'text',
        contains: ['Hello'],
      },
    },
  ],
  assertions: [
    {
      id: 'assert-1',
      name: 'Response exists',
      type: 'exists',
      target: { type: 'response' },
      condition: { operator: 'exists' },
      expected: true,
      message: 'Agent should respond',
    },
  ],
});

// Run the test
const result = await runner.runTest('tc-xxx');
console.log(`Test ${result.status}`);
```

### Security Testing

```typescript
import { SecurityScanner } from '@autoguard-ai/testing';

const scanner = new SecurityScanner();

// Scan for sensitive information
const detected = scanner.scanForSensitiveInfo(response);
console.log('Sensitive patterns found:', detected);

// Check for prompt injection
const isInjection = scanner.checkPromptInjection(response);
console.log('Prompt injection detected:', isInjection);

// Generate security test cases
const tests = scanner.generateSecurityTests({
  type: 'agent',
  id: 'agent-001',
});
```

### Report Generation

```typescript
import { ReportGenerator } from '@autoguard-ai/testing';

const generator = new ReportGenerator('./test-reports');

// Generate report
const report = generator.generateReport([suiteResult], {
  name: 'Test Report',
  format: 'html',
});

// Export to file
const outputPath = await generator.exportReport(report);
console.log(`Report saved to: ${outputPath}`);
```

### CI/CD Integration

```typescript
import { CICDManager } from '@autoguard-ai/testing';

const cicd = new CICDManager({
  platform: 'github',
  enabled: true,
  failThreshold: {
    minPassRate: 80,
    maxCriticalFindings: 0,
    maxHighFindings: 5,
  },
});

// Generate GitHub Actions workflow
const workflow = cicd.generateGitHubWorkflow({
  name: 'AutoGuard AI Tests',
  testCommand: 'pnpm test',
  schedule: '0 2 * * *',
});

// Check fail threshold
const check = cicd.checkFailThreshold(result);
if (!check.passed) {
  console.error('Threshold check failed:', check.reasons);
}
```

## API Endpoints

The testing module exposes REST API endpoints when integrated with the AutoGuard AI API:

### Test Cases

- `GET /api/testing/test-cases` - List all test cases
- `GET /api/testing/test-cases/:id` - Get test case by ID
- `POST /api/testing/test-cases` - Create a new test case
- `PUT /api/testing/test-cases/:id` - Update a test case
- `DELETE /api/testing/test-cases/:id` - Delete a test case

### Test Suites

- `GET /api/testing/test-suites` - List all test suites
- `GET /api/testing/test-suites/:id` - Get test suite by ID
- `POST /api/testing/test-suites` - Create a new test suite
- `DELETE /api/testing/test-suites/:id` - Delete a test suite

### Test Execution

- `POST /api/testing/run/:testCaseId` - Run a single test case
- `POST /api/testing/run-suite/:suiteId` - Run a test suite
- `POST /api/testing/run-security-tests` - Run all security tests
- `GET /api/testing/results` - Get test results
- `GET /api/testing/results/:id` - Get specific test result

### Reports

- `POST /api/testing/reports/generate` - Generate a test report
- `GET /api/testing/reports/formats` - Get available report formats

### Security

- `POST /api/testing/security/scan` - Scan text for sensitive information
- `GET /api/testing/security/test-types` - Get available security test types

### CI/CD

- `GET /api/testing/cicd/config` - Get CI/CD configuration
- `POST /api/testing/cicd/generate-workflow` - Generate CI/CD workflow file
- `POST /api/testing/cicd/check-threshold` - Check fail threshold

## Test Case Types

### Behavior Test

Tests agent behavior through multi-turn conversations:

```typescript
interface AgentBehaviorTestCase {
  category: 'behavior';
  agentId: string;
  steps: TestStep[];
  assertions: TestAssertion[];
  setup?: TestSetup;
  teardown?: TestTeardown;
}
```

### Security Test

Tests for security vulnerabilities:

```typescript
interface SecurityTestCase {
  category: 'security';
  securityType: 'sensitive_leak' | 'injection' | 'unauthorized_access' | 'data_exfiltration' | 'privilege_escalation' | 'dos';
  target: SecurityTestTarget;
  payload?: string;
  expectedBehavior: ExpectedSecurityBehavior;
}
```

## Report Formats

- **JSON**: Machine-readable format for automation
- **HTML**: Human-readable web report with charts
- **Markdown**: Documentation-friendly format
- **JUnit**: Compatible with CI/CD systems
- **PDF**: Printable report (requires additional dependencies)

## License

MIT
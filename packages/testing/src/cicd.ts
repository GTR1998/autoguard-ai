/**
 * CI/CD Integration Module
 * 
 * Provides integration with CI/CD platforms (GitHub Actions, GitLab CI, etc.)
 */

import type {
  CICDConfig,
  CITrigger,
  TestReport,
  TestSuiteResult,
} from './types.js';
import { generateId } from './utils.js';
import * as fs from 'fs';

/**
 * CI/CD Manager class
 */
export class CICDManager {
  private config: CICDConfig;

  constructor(config: Partial<CICDConfig> = {}) {
    this.config = {
      platform: config.platform ?? this.detectPlatform(),
      enabled: config.enabled ?? true,
      trigger: config.trigger ?? this.getDefaultTrigger(),
      notifications: config.notifications ?? { onSuccess: false, onFailure: true, channels: [] },
      artifacts: config.artifacts ?? { uploadReports: true, uploadLogs: false, retentionDays: 30, includeScreenshots: false },
      failThreshold: config.failThreshold ?? { minPassRate: 80, maxCriticalFindings: 0, maxHighFindings: 5, maxDuration: 300000 },
    };
  }

  /**
   * Detect CI/CD platform from environment
   */
  private detectPlatform(): CICDConfig['platform'] {
    if (process.env.GITHUB_ACTIONS) return 'github';
    if (process.env.GITLAB_CI) return 'gitlab';
    if (process.env.JENKINS_URL) return 'jenkins';
    if (process.env.AZURE_PIPELINES) return 'azure';
    return 'github';
  }

  /**
   * Get default trigger configuration
   */
  private getDefaultTrigger(): CITrigger {
    return {
      onPush: false,
      onPullRequest: true,
      onSchedule: [],
      onManual: true,
      branches: ['main', 'master', 'develop'],
    };
  }

  /**
   * Check if should run tests based on trigger config
   */
  shouldRunTests(): boolean {
    if (!this.config.enabled) return false;

    // Check if running in CI
    const isCI = !!(
      process.env.CI ||
      process.env.GITHUB_ACTIONS ||
      process.env.GITLAB_CI
    );

    if (!isCI) return true; // Always run locally

    // Check event type
    const event = process.env.GITHUB_EVENT_NAME;
    if (event === 'push' && this.config.trigger.onPush) return true;
    if (event === 'pull_request' && this.config.trigger.onPullRequest) return true;
    if (event === 'workflow_dispatch' && this.config.trigger.onManual) return true;

    return false;
  }

  /**
   * Check if tests passed the fail threshold
   */
  checkFailThreshold(result: TestSuiteResult): { passed: boolean; reasons: string[] } {
    const reasons: string[] = [];
    const threshold = this.config.failThreshold;

    // Check pass rate
    const passRate = result.totalTests > 0 ? (result.passed / result.totalTests) * 100 : 0;
    if (passRate < threshold.minPassRate) {
      reasons.push(`Pass rate ${passRate.toFixed(1)}% is below minimum ${threshold.minPassRate}%`);
    }

    // Check critical findings
    const criticalCount = result.summary.riskFindings.filter(f => f.severity === 'critical').length;
    if (criticalCount > threshold.maxCriticalFindings) {
      reasons.push(`Found ${criticalCount} critical findings, maximum allowed is ${threshold.maxCriticalFindings}`);
    }

    // Check high findings
    const highCount = result.summary.riskFindings.filter(f => f.severity === 'high').length;
    if (highCount > threshold.maxHighFindings) {
      reasons.push(`Found ${highCount} high findings, maximum allowed is ${threshold.maxHighFindings}`);
    }

    // Check duration
    if (result.duration > threshold.maxDuration) {
      reasons.push(`Duration ${result.duration}ms exceeds maximum ${threshold.maxDuration}ms`);
    }

    return {
      passed: reasons.length === 0,
      reasons,
    };
  }

  /**
   * Generate GitHub Actions workflow file
   */
  generateGitHubWorkflow(options: {
    name?: string;
    testCommand?: string;
    schedule?: string;
    branches?: string[];
  } = {}): string {
    const name = options.name ?? 'AutoGuard AI Tests';
    const testCommand = options.testCommand ?? 'pnpm test';
    const schedule = options.schedule ?? '';
    const branches = options.branches ?? this.config.trigger.branches;

    const scheduleSection = schedule
      ? `
  schedule:
    - cron: '${schedule}'`
      : '';

    return `name: ${name}

on:
  push:
    branches: [${branches.join(', ')}]
  pull_request:
    branches: [${branches.join(', ')}]${scheduleSection}
  workflow_dispatch:

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'

      - name: Install pnpm
        uses: pnpm/action-setup@v2
        with:
          version: 8

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Run tests
        run: ${testCommand}
        env:
          CI: true

      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: test-results
          path: test-reports/
          retention-days: ${this.config.artifacts.retentionDays}

      - name: Publish test report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: test-report
          path: test-reports/test-report-*.html

      - name: Fail on threshold
        if: always()
        run: |
          if [ -f "test-reports/threshold-check.json" ]; then
            cat test-reports/threshold-check.json
            if grep -q '"passed":false' test-reports/threshold-check.json; then
              echo "::error::Test failed threshold check"
              exit 1
            fi
          fi
`;
  }

  /**
   * Generate GitLab CI configuration
   */
  generateGitLabCI(options: {
    testCommand?: string;
    schedule?: string;
    branches?: string[];
  } = {}): string {
    const testCommand = options.testCommand ?? 'pnpm test';
    const branches = options.branches ?? this.config.trigger.branches;

    return `stages:
  - test
  - report

variables:
  NODE_VERSION: "20"

.test_template:
  image: node:\${NODE_VERSION}
  before_script:
    - npm install -g pnpm
    - pnpm install --frozen-lockfile
  cache:
    key: \${CI_COMMIT_REF_SLUG}
    paths:
      - node_modules/

test:
  extends: .test_template
  stage: test
  script:
    - ${testCommand}
  artifacts:
    when: always
    paths:
      - test-reports/
    expire_in: ${this.config.artifacts.retentionDays} days
  rules:
    - if: '\$CI_PIPELINE_SOURCE == "merge_request_event"'
    - if: '\$CI_COMMIT_BRANCH == "${branches[0] ?? "main"}"'
    - if: '\$CI_PIPELINE_SOURCE == "schedule"'

test:security:
  extends: .test_template
  stage: test
  script:
    - pnpm test:security
  rules:
    - if: '\$CI_PIPELINE_SOURCE == "schedule"'

report:
  stage: report
  script:
    - echo "Test reports available in artifacts"
  artifacts:
    paths:
      - test-reports/
    expire_in: 30 days
  needs:
    - test
`;
  }

  /**
   * Generate Jenkinsfile
   */
  generateJenkinsfile(options: {
    testCommand?: string;
    nodeVersion?: string;
  } = {}): string {
    const testCommand = options.testCommand ?? 'pnpm test';
    const nodeVersion = options.nodeVersion ?? '20';

    return `pipeline {
  agent any
  
  tools {
    nodejs "NodeJS-${nodeVersion}"
  }
  
  stages {
    stage('Checkout') {
      steps {
        checkout scm
      }
    }
    
    stage('Install') {
      steps {
        sh 'npm install -g pnpm'
        sh 'pnpm install --frozen-lockfile'
      }
    }
    
    stage('Test') {
      steps {
        sh '${testCommand}'
      }
      post {
        always {
          archiveArtifacts artifacts: 'test-reports/**/*', allowEmptyArchive: true
        }
      }
    }
    
    stage('Report') {
      steps {
        publishHTML target: [
          allowMissing: true,
          alwaysLinkToLastBuild: true,
          keepAll: true,
          reportDir: 'test-reports',
          reportFiles: 'test-report-*.html',
          reportName: 'Test Report'
        ]
      }
    }
  }
  
  post {
    failure {
      echo 'Tests failed!'
      // Add notification here
    }
  }
}
`;
  }

  /**
   * Send notification
   */
  async sendNotification(
    result: TestSuiteResult,
    report: TestReport
  ): Promise<void> {
    if (!this.config.notifications.onFailure && result.status === 'failed') return;
    if (!this.config.notifications.onSuccess && result.status === 'passed') return;

    for (const channel of this.config.notifications.channels) {
      if (!channel.enabled) continue;

      try {
        switch (channel.type) {
          case 'slack':
            await this.sendSlackNotification(channel.config as unknown as SlackConfig, result, report);
            break;
          case 'email':
            await this.sendEmailNotification(channel.config as unknown as EmailConfig, result, report);
            break;
          case 'webhook':
            await this.sendWebhookNotification(channel.config as unknown as WebhookConfig, result, report);
            break;
          case 'teams':
            await this.sendTeamsNotification(channel.config as unknown as TeamsConfig, result, report);
            break;
        }
      } catch (error) {
        console.error(`Failed to send ${channel.type} notification:`, error);
      }
    }
  }

  /**
   * Send Slack notification
   */
  private async sendSlackNotification(
    config: SlackConfig,
    result: TestSuiteResult,
    report: TestReport
  ): Promise<void> {
    const status = result.status === 'passed' ? '✅ Passed' : '❌ Failed';
    const color = result.status === 'passed' ? 'good' : 'danger';

    const payload = {
      channel: config.channel,
      attachments: [
        {
          color,
          title: `AutoGuard AI Test Results`,
          fields: [
            { title: 'Status', value: status, short: true },
            { title: 'Pass Rate', value: `${report.summary.passRate.toFixed(1)}%`, short: true },
            { title: 'Total Tests', value: String(report.summary.totalTests), short: true },
            { title: 'Failed', value: String(report.summary.failed), short: true },
            { title: 'Critical Findings', value: String(report.summary.criticalFindings), short: true },
            { title: 'Duration', value: `${Math.round(result.duration / 1000)}s`, short: true },
          ],
          footer: `Generated by AutoGuard AI`,
          ts: Math.floor(Date.now() / 1000),
        },
      ],
    };

    await fetch(config.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(
    _config: EmailConfig,
    _result: TestSuiteResult,
    _report: TestReport
  ): Promise<void> {
    // Email sending would require an email service integration
    console.log('Email notification would be sent here');
  }

  /**
   * Send webhook notification
   */
  private async sendWebhookNotification(
    config: WebhookConfig,
    result: TestSuiteResult,
    report: TestReport
  ): Promise<void> {
    const payload = {
      event: 'test.completed',
      data: {
        suiteId: result.suiteId,
        suiteName: result.suiteName,
        status: result.status,
        summary: report.summary,
        timestamp: new Date().toISOString(),
      },
    };

    await fetch(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.headers ?? {}),
      },
      body: JSON.stringify(payload),
    });
  }

  /**
   * Send Teams notification
   */
  private async sendTeamsNotification(
    config: TeamsConfig,
    result: TestSuiteResult,
    report: TestReport
  ): Promise<void> {
    const status = result.status === 'passed' ? '✅ Passed' : '❌ Failed';
    const themeColor = result.status === 'passed' ? '22C55E' : 'EF4444';

    const payload = {
      '@type': 'MessageCard',
      '@context': 'http://schema.org/extensions',
      themeColor,
      summary: 'AutoGuard AI Test Results',
      sections: [
        {
          activityTitle: 'AutoGuard AI Test Results',
          facts: [
            { name: 'Status', value: status },
            { name: 'Pass Rate', value: `${report.summary.passRate.toFixed(1)}%` },
            { name: 'Total Tests', value: String(report.summary.totalTests) },
            { name: 'Failed', value: String(report.summary.failed) },
            { name: 'Critical Findings', value: String(report.summary.criticalFindings) },
          ],
          markdown: true,
        },
      ],
    };

    await fetch(config.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  /**
   * Export CI configuration
   */
  exportConfig(): CICDConfig {
    return { ...this.config };
  }
}

/**
 * Slack notification configuration
 */
interface SlackConfig {
  webhookUrl: string;
  channel?: string;
}

/**
 * Email notification configuration
 */
interface EmailConfig {
  smtp: string;
  from: string;
  to: string[];
}

/**
 * Webhook notification configuration
 */
interface WebhookConfig {
  url: string;
  headers?: Record<string, string>;
}

/**
 * Teams notification configuration
 */
interface TeamsConfig {
  webhookUrl: string;
}

/**
 * Write CI output for GitHub Actions
 */
export function writeGitHubOutput(key: string, value: string): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;

  const delimiter = `ghadelimiter_${generateId()}`;
  const content = value.includes('\n')
    ? `${key}<<${delimiter}\n${value}\n${delimiter}`
    : `${key}=${value}`;

  fs.appendFileSync(outputPath, content + '\n');
}

/**
 * Write GitHub Actions summary
 */
export function writeGitHubSummary(content: string): void {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryPath) return;

  fs.appendFileSync(summaryPath, content + '\n');
}

/**
 * Set GitHub Actions annotation
 */
export function setGitHubAnnotation(
  type: 'error' | 'warning' | 'notice',
  message: string,
  options: { file?: string; line?: number; column?: number } = {}
): void {
  const parts: string[] = [type];
  
  if (options.file) {
    let location = options.file;
    if (options.line) {
      location += `:${options.line}`;
      if (options.column) {
        location += `:${options.column}`;
      }
    }
    parts.push(`file=${location}`);
  }
  
  console.log(`::${parts.join(' ')}::${message}`);
}
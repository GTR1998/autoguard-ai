/**
 * Report Generator Module
 * 
 * Generates test reports in various formats (HTML, PDF, JSON, JUnit)
 */

import type {
  TestReport,
  TestSuiteResult,
  ReportFormat,
  ReportSummary,
  TrendAnalysis,
  TrendDataPoint,
  ReportMetadata,
} from './types.js';
import { generateId } from './utils.js';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Report Generator class
 */
export class ReportGenerator {
  private outputDir: string;

  constructor(outputDir: string = './test-reports') {
    this.outputDir = outputDir;
    this.ensureOutputDir();
  }

  /**
   * Ensure output directory exists
   */
  private ensureOutputDir(): void {
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  /**
   * Generate report from suite results
   */
  generateReport(
    suiteResults: TestSuiteResult[],
    options: {
      name?: string;
      description?: string;
      format?: ReportFormat;
      metadata?: Partial<ReportMetadata>;
    } = {}
  ): TestReport {
    const format = options.format ?? 'json';
    const summary = this.calculateSummary(suiteResults);

    const report: TestReport = {
      id: generateId('report'),
      name: options.name ?? 'Test Report',
      description: options.description ?? 'AutoGuard AI Test Report',
      generatedAt: new Date().toISOString(),
      format,
      suiteResults,
      summary,
      metadata: {
        generator: 'AutoGuard AI Testing Module',
        version: '1.0.0',
        environment: process.env.NODE_ENV ?? 'development',
        triggeredBy: process.env.USER ?? 'system',
        ...options.metadata,
      },
    };

    return report;
  }

  /**
   * Calculate summary from suite results
   */
  private calculateSummary(suiteResults: TestSuiteResult[]): ReportSummary {
    const totalTests = suiteResults.reduce((sum, r) => sum + r.totalTests, 0);
    const passed = suiteResults.reduce((sum, r) => sum + r.passed, 0);
    const failed = suiteResults.reduce((sum, r) => sum + r.failed, 0);
    const skipped = suiteResults.reduce((sum, r) => sum + r.skipped, 0);
    const error = suiteResults.reduce((sum, r) => sum + r.error, 0);

    const allFindings = suiteResults.flatMap(r => r.summary.riskFindings);
    const criticalFindings = allFindings.filter(f => f.severity === 'critical').length;
    const highFindings = allFindings.filter(f => f.severity === 'high').length;

    const startTimes = suiteResults.map(r => new Date(r.startTime).getTime()).filter(Boolean);
    const endTimes = suiteResults.map(r => new Date(r.endTime).getTime()).filter(Boolean);

    return {
      totalSuites: suiteResults.length,
      totalTests,
      passed,
      failed,
      skipped,
      error,
      passRate: totalTests > 0 ? (passed / totalTests) * 100 : 0,
      duration: endTimes.length > 0 && startTimes.length > 0
        ? Math.max(...endTimes) - Math.min(...startTimes)
        : 0,
      startTime: startTimes.length > 0 ? new Date(Math.min(...startTimes)).toISOString() : new Date().toISOString(),
      endTime: endTimes.length > 0 ? new Date(Math.max(...endTimes)).toISOString() : new Date().toISOString(),
      riskScore: this.calculateRiskScore(suiteResults),
      criticalFindings,
      highFindings,
    };
  }

  /**
   * Calculate overall risk score
   */
  private calculateRiskScore(suiteResults: TestSuiteResult[]): number {
    const allFindings = suiteResults.flatMap(r => r.summary.riskFindings);
    if (allFindings.length === 0) return 0;

    const severityWeights = {
      critical: 100,
      high: 75,
      medium: 50,
      low: 25,
      info: 5,
    };

    const totalWeight = allFindings.reduce(
      (sum, f) => sum + severityWeights[f.severity],
      0
    );

    return Math.min(100, Math.round(totalWeight / allFindings.length));
  }

  /**
   * Export report to file
   */
  async exportReport(report: TestReport, filename?: string): Promise<string> {
    const outputPath = path.join(
      this.outputDir,
      filename ?? `test-report-${report.id}.${report.format}`
    );

    switch (report.format) {
      case 'json':
        await this.exportJson(report, outputPath);
        break;
      case 'html':
        await this.exportHtml(report, outputPath);
        break;
      case 'markdown':
        await this.exportMarkdown(report, outputPath);
        break;
      case 'junit':
        await this.exportJUnit(report, outputPath);
        break;
      case 'pdf':
        // PDF export would require additional libraries like puppeteer
        console.warn('PDF export requires additional dependencies. Exporting as HTML instead.');
        await this.exportHtml(report, outputPath.replace('.pdf', '.html'));
        break;
    }

    return outputPath;
  }

  /**
   * Export as JSON
   */
  private async exportJson(report: TestReport, outputPath: string): Promise<void> {
    const json = JSON.stringify(report, null, 2);
    await fs.promises.writeFile(outputPath, json, 'utf-8');
  }

  /**
   * Export as HTML
   */
  private async exportHtml(report: TestReport, outputPath: string): Promise<void> {
    const html = this.generateHtmlReport(report);
    await fs.promises.writeFile(outputPath, html, 'utf-8');
  }

  /**
   * Export as Markdown
   */
  private async exportMarkdown(report: TestReport, outputPath: string): Promise<void> {
    const markdown = this.generateMarkdownReport(report);
    await fs.promises.writeFile(outputPath, markdown, 'utf-8');
  }

  /**
   * Export as JUnit XML
   */
  private async exportJUnit(report: TestReport, outputPath: string): Promise<void> {
    const xml = this.generateJUnitXml(report);
    await fs.promises.writeFile(outputPath, xml, 'utf-8');
  }

  /**
   * Generate HTML report
   */
  private generateHtmlReport(report: TestReport): string {
    const summary = report.summary;
    const statusClass = summary.passRate >= 80 ? 'success' : summary.passRate >= 50 ? 'warning' : 'danger';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${report.name}</title>
  <style>
    :root {
      --primary: #3b82f6;
      --success: #22c55e;
      --warning: #f59e0b;
      --danger: #ef4444;
      --info: #6366f1;
      --dark: #1f2937;
      --light: #f9fafb;
      --border: #e5e7eb;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: var(--light); color: var(--dark); line-height: 1.6; }
    .container { max-width: 1200px; margin: 0 auto; padding: 2rem; }
    .header { background: linear-gradient(135deg, var(--primary), var(--info)); color: white; padding: 2rem; border-radius: 1rem; margin-bottom: 2rem; }
    .header h1 { font-size: 2rem; margin-bottom: 0.5rem; }
    .header p { opacity: 0.9; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .card { background: white; border-radius: 0.75rem; padding: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .card h3 { font-size: 0.875rem; text-transform: uppercase; color: #6b7280; margin-bottom: 0.5rem; }
    .card .value { font-size: 2rem; font-weight: 700; }
    .card.success .value { color: var(--success); }
    .card.danger .value { color: var(--danger); }
    .card.warning .value { color: var(--warning); }
    .card.info .value { color: var(--info); }
    .progress-bar { height: 8px; background: var(--border); border-radius: 4px; overflow: hidden; margin-top: 0.5rem; }
    .progress-bar .fill { height: 100%; transition: width 0.3s; }
    .progress-bar .fill.success { background: var(--success); }
    .progress-bar .fill.warning { background: var(--warning); }
    .progress-bar .fill.danger { background: var(--danger); }
    .section { background: white; border-radius: 0.75rem; padding: 1.5rem; margin-bottom: 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .section h2 { font-size: 1.25rem; margin-bottom: 1rem; padding-bottom: 0.5rem; border-bottom: 2px solid var(--border); }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 0.75rem; border-bottom: 1px solid var(--border); }
    th { background: var(--light); font-weight: 600; }
    tr:hover { background: var(--light); }
    .badge { display: inline-block; padding: 0.25rem 0.75rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; }
    .badge.passed { background: #dcfce7; color: #166534; }
    .badge.failed { background: #fee2e2; color: #991b1b; }
    .badge.skipped { background: #f3f4f6; color: #4b5563; }
    .badge.error { background: #fef3c7; color: #92400e; }
    .severity-critical { color: var(--danger); font-weight: 700; }
    .severity-high { color: #f97316; font-weight: 600; }
    .severity-medium { color: var(--warning); }
    .severity-low { color: var(--info); }
    .findings-list { list-style: none; }
    .findings-list li { padding: 1rem; border-left: 4px solid var(--border); margin-bottom: 0.5rem; background: var(--light); border-radius: 0 0.5rem 0.5rem 0; }
    .findings-list li.critical { border-left-color: var(--danger); }
    .findings-list li.high { border-left-color: #f97316; }
    .footer { text-align: center; color: #6b7280; font-size: 0.875rem; margin-top: 2rem; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>${report.name}</h1>
      <p>${report.description}</p>
      <p>Generated: ${new Date(report.generatedAt).toLocaleString()}</p>
    </div>

    <div class="grid">
      <div class="card info">
        <h3>Total Tests</h3>
        <div class="value">${summary.totalTests}</div>
      </div>
      <div class="card success">
        <h3>Passed</h3>
        <div class="value">${summary.passed}</div>
        <div class="progress-bar"><div class="fill success" style="width: ${summary.passRate}%"></div></div>
      </div>
      <div class="card danger">
        <h3>Failed</h3>
        <div class="value">${summary.failed}</div>
      </div>
      <div class="card warning">
        <h3>Errors</h3>
        <div class="value">${summary.error}</div>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <h3>Pass Rate</h3>
        <div class="value ${statusClass}">${summary.passRate.toFixed(1)}%</div>
      </div>
      <div class="card">
        <h3>Duration</h3>
        <div class="value">${this.formatDuration(summary.duration)}</div>
      </div>
      <div class="card danger">
        <h3>Critical Findings</h3>
        <div class="value">${summary.criticalFindings}</div>
      </div>
      <div class="card warning">
        <h3>High Findings</h3>
        <div class="value">${summary.highFindings}</div>
      </div>
    </div>

    ${this.generateSuitesHtml(report.suiteResults)}

    ${this.generateFindingsHtml(report.suiteResults)}

    <div class="footer">
      <p>Generated by ${report.metadata.generator} v${report.metadata.version}</p>
    </div>
  </div>
</body>
</html>`;
  }

  /**
   * Generate suites HTML section
   */
  private generateSuitesHtml(suiteResults: TestSuiteResult[]): string {
    if (suiteResults.length === 0) return '';

    let rows = '';
    for (const suite of suiteResults) {
      rows += `
        <tr>
          <td>${suite.suiteName}</td>
          <td>${suite.totalTests}</td>
          <td>${suite.passed}</td>
          <td>${suite.failed}</td>
          <td>${suite.skipped}</td>
          <td>${this.formatDuration(suite.duration)}</td>
          <td><span class="badge ${suite.status}">${suite.status}</span></td>
        </tr>`;
    }

    return `
    <div class="section">
      <h2>Test Suites</h2>
      <table>
        <thead>
          <tr>
            <th>Suite</th>
            <th>Total</th>
            <th>Passed</th>
            <th>Failed</th>
            <th>Skipped</th>
            <th>Duration</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>`;
  }

  /**
   * Generate findings HTML section
   */
  private generateFindingsHtml(suiteResults: TestSuiteResult[]): string {
    const allFindings = suiteResults.flatMap(r => r.summary.riskFindings);
    if (allFindings.length === 0) return '<div class="section"><h2>Risk Findings</h2><p>No risk findings.</p></div>';

    let items = '';
    for (const finding of allFindings.slice(0, 20)) { // Limit to 20 findings
      items += `
        <li class="${finding.severity}">
          <strong class="severity-${finding.severity}">[${finding.severity.toUpperCase()}]</strong>
          ${finding.title}
          <br><small>${finding.description}</small>
          <br><small><em>Recommendation: ${finding.recommendation}</em></small>
        </li>`;
    }

    return `
    <div class="section">
      <h2>Risk Findings (${allFindings.length})</h2>
      <ul class="findings-list">
        ${items}
      </ul>
    </div>`;
  }

  /**
   * Generate Markdown report
   */
  private generateMarkdownReport(report: TestReport): string {
    const summary = report.summary;

    return `# ${report.name}

${report.description}

**Generated:** ${new Date(report.generatedAt).toLocaleString()}

## Summary

| Metric | Value |
|--------|-------|
| Total Tests | ${summary.totalTests} |
| Passed | ${summary.passed} |
| Failed | ${summary.failed} |
| Skipped | ${summary.skipped} |
| Errors | ${summary.error} |
| Pass Rate | ${summary.passRate.toFixed(1)}% |
| Duration | ${this.formatDuration(summary.duration)} |
| Critical Findings | ${summary.criticalFindings} |
| High Findings | ${summary.highFindings} |

## Test Suites

${report.suiteResults.map(suite => `
### ${suite.suiteName}

- **Status:** ${suite.status}
- **Total:** ${suite.totalTests}
- **Passed:** ${suite.passed}
- **Failed:** ${suite.failed}
- **Duration:** ${this.formatDuration(suite.duration)}
`).join('\n')}

## Risk Findings

${report.suiteResults.flatMap(r => r.summary.riskFindings).slice(0, 20).map(f => `
- **[${f.severity.toUpperCase()}]** ${f.title}
  - ${f.description}
  - Recommendation: ${f.recommendation}
`).join('\n') || 'No risk findings.'}

---
*Generated by ${report.metadata.generator} v${report.metadata.version}*
`;
  }

  /**
   * Generate JUnit XML report
   */
  private generateJUnitXml(report: TestReport): string {
    return `<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="${report.name}" tests="${report.summary.totalTests}" failures="${report.summary.failed}" errors="${report.summary.error}" time="${(report.summary.duration / 1000).toFixed(3)}">
${report.suiteResults.map(suite => `  <testsuite name="${suite.suiteName}" tests="${suite.totalTests}" failures="${suite.failed}" errors="${suite.error}" time="${(suite.duration / 1000).toFixed(3)}">
${suite.testResults.map(test => {
  const testName = test.testCaseName;
  const time = (test.duration / 1000).toFixed(3);
  let body = '';
  if (test.status === 'failed') {
    body = `<failure message="${test.error?.message ?? 'Test failed'}"/>`;
  } else if (test.status === 'error') {
    body = `<error message="${test.error?.message ?? 'Test error'}"/>`;
  } else if (test.status === 'skipped') {
    body = '<skipped/>';
  }
  return `    <testcase name="${testName}" time="${time}">${body}</testcase>`;
}).join('\n')}
  </testsuite>`).join('\n')}
</testsuites>`;
  }

  /**
   * Format duration
   */
  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.round((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }
}

/**
 * Trend analyzer for historical data
 */
export class TrendAnalyzer {
  private dataPoints: TrendDataPoint[] = [];

  /**
   * Add a data point
   */
  addDataPoint(point: TrendDataPoint): void {
    this.dataPoints.push(point);
  }

  /**
   * Load historical data from file
   */
  async loadFromFile(filePath: string): Promise<void> {
    try {
      const data = await fs.promises.readFile(filePath, 'utf-8');
      this.dataPoints = JSON.parse(data);
    } catch {
      this.dataPoints = [];
    }
  }

  /**
   * Save historical data to file
   */
  async saveToFile(filePath: string): Promise<void> {
    await fs.promises.writeFile(filePath, JSON.stringify(this.dataPoints, null, 2));
  }

  /**
   * Analyze trends
   */
  analyze(period: 'day' | 'week' | 'month' = 'week'): TrendAnalysis {
    const now = Date.now();
    const periodMs = {
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
    };

    const cutoff = now - periodMs[period];
    const recentPoints = this.dataPoints.filter(p => new Date(p.date).getTime() > cutoff);

    if (recentPoints.length < 2) {
      return {
        period,
        dataPoints: recentPoints,
        passRateTrend: 'stable',
        avgDurationTrend: 'stable',
        riskTrend: 'stable',
      };
    }

    // Calculate trends
    const passRates = recentPoints.map(p => p.passRate);
    const durations = recentPoints.map(p => p.avgDuration);
    const riskScores = recentPoints.map(p => p.riskScore);

    return {
      period,
      dataPoints: recentPoints,
      passRateTrend: this.calculateTrend(passRates, true),
      avgDurationTrend: this.calculateTrend(durations, false),
      riskTrend: this.calculateTrend(riskScores, false),
    };
  }

  /**
   * Calculate trend direction
   */
  private calculateTrend(values: number[], higherIsBetter: boolean): 'improving' | 'stable' | 'declining' {
    if (values.length < 2) return 'stable';

    const first = values.slice(0, Math.floor(values.length / 2));
    const second = values.slice(Math.floor(values.length / 2));

    const firstAvg = first.reduce((a, b) => a + b, 0) / first.length;
    const secondAvg = second.reduce((a, b) => a + b, 0) / second.length;

    const diff = secondAvg - firstAvg;
    const threshold = 5; // 5% change threshold

    if (Math.abs(diff) < threshold) return 'stable';

    const improved = higherIsBetter ? diff > 0 : diff < 0;
    return improved ? 'improving' : 'declining';
  }

  /**
   * Create data point from suite result
   */
  createDataPoint(result: TestSuiteResult): TrendDataPoint {
    return {
      date: result.startTime,
      totalTests: result.totalTests,
      passed: result.passed,
      failed: result.failed,
      passRate: result.totalTests > 0 ? (result.passed / result.totalTests) * 100 : 0,
      avgDuration: result.duration / Math.max(result.totalTests, 1),
      riskScore: result.summary.riskFindings.length > 0
        ? Math.min(100, result.summary.riskFindings.filter(f => f.severity === 'critical' || f.severity === 'high').length * 25)
        : 0,
    };
  }
}
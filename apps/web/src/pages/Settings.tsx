import { useState } from 'react';
import { Settings as SettingsIcon, Bell, Shield, AlertTriangle, Save, Check, X } from 'lucide-react';
import type { AppSettings, AlertRule } from '@autoguard-ai/shared';
import { getSettings, updateSettings, getAlertRules, updateAlertRule, deleteAlertRule } from '../lib/api';

function Settings() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [alertRules, setAlertRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useState(() => {
    async function fetchData() {
      const [settingsResult, rulesResult] = await Promise.all([
        getSettings(),
        getAlertRules()
      ]);

      if (settingsResult.success && settingsResult.data) {
        setSettings(settingsResult.data);
      } else {
        setError(settingsResult.error || 'Failed to load settings');
      }

      if (rulesResult.success && rulesResult.data) {
        setAlertRules(rulesResult.data);
      }

      setLoading(false);
    }
    fetchData();
  });

  async function handleSaveSettings() {
    if (!settings) return;
    
    setSaving(true);
    const result = await updateSettings({
      riskThresholds: settings.riskThresholds,
      notifications: settings.notifications
    });

    if (result.success) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else {
      setError(result.error || 'Failed to save settings');
    }
    setSaving(false);
  }

  async function handleToggleRule(rule: AlertRule) {
    const result = await updateAlertRule(rule.id, { enabled: !rule.enabled });
    if (result.success && result.data) {
      setAlertRules(prev => prev.map(r => r.id === rule.id ? result.data! : r));
    }
  }

  async function handleDeleteRule(ruleId: string) {
    if (!confirm('Are you sure you want to delete this alert rule?')) return;
    
    const result = await deleteAlertRule(ruleId);
    if (result.success) {
      setAlertRules(prev => prev.filter(r => r.id !== ruleId));
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <SettingsIcon className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <X className="h-12 w-12 text-destructive mx-auto mb-4" />
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  if (!settings) return null;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold flex items-center gap-2">
          <SettingsIcon className="h-6 w-6" />
          Settings
        </h2>
        <button 
          onClick={handleSaveSettings}
          disabled={saving}
          className="btn btn-primary"
        >
          {saving ? (
            <span className="animate-pulse">Saving...</span>
          ) : saved ? (
            <>
              <Check className="h-4 w-4 mr-2" />
              Saved!
            </>
          ) : (
            <>
              <Save className="h-4 w-4 mr-2" />
              Save Changes
            </>
          )}
        </button>
      </div>

      {/* Risk Thresholds */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Risk Thresholds</h3>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Configure the score ranges for each risk level.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-green-600 mb-1">Low (0 - )</label>
            <input
              type="number"
              value={settings.riskThresholds.medium}
              onChange={(e) => setSettings({
                ...settings,
                riskThresholds: {
                  ...settings.riskThresholds,
                  medium: parseInt(e.target.value) || 25
                }
              })}
              className="input w-full"
              min="0"
              max="100"
            />
            <p className="text-xs text-muted-foreground mt-1">Medium starts at</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-yellow-600 mb-1">Medium ( - )</label>
            <input
              type="number"
              value={settings.riskThresholds.high}
              onChange={(e) => setSettings({
                ...settings,
                riskThresholds: {
                  ...settings.riskThresholds,
                  high: parseInt(e.target.value) || 50
                }
              })}
              className="input w-full"
              min="0"
              max="100"
            />
            <p className="text-xs text-muted-foreground mt-1">High starts at</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-orange-600 mb-1">High ( - )</label>
            <input
              type="number"
              value={settings.riskThresholds.critical}
              onChange={(e) => setSettings({
                ...settings,
                riskThresholds: {
                  ...settings.riskThresholds,
                  critical: parseInt(e.target.value) || 75
                }
              })}
              className="input w-full"
              min="0"
              max="100"
            />
            <p className="text-xs text-muted-foreground mt-1">Critical starts at</p>
          </div>
          <div className="flex items-end">
            <div className="p-3 bg-red-50 rounded-md w-full">
              <span className="text-sm font-medium text-red-600">Critical</span>
              <p className="text-xs text-muted-foreground">Score 75-100</p>
            </div>
          </div>
        </div>
      </div>

      {/* Alert Rules */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <AlertTriangle className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Alert Rules</h3>
        </div>
        <p className="text-sm text-muted-foreground mb-4">
          Configure when alerts should be triggered.
        </p>
        <div className="space-y-3">
          {alertRules.map(rule => (
            <div key={rule.id} className="flex items-center justify-between p-3 bg-muted rounded-md">
              <div>
                <p className="font-medium">{rule.name}</p>
                <p className="text-sm text-muted-foreground">{rule.description}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  rule.severity === 'critical' ? 'bg-red-100 text-red-800' :
                  rule.severity === 'high' ? 'bg-orange-100 text-orange-800' :
                  rule.severity === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                  'bg-green-100 text-green-800'
                }`}>
                  {rule.severity}
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() => handleToggleRule(rule)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                </label>
                <button
                  onClick={() => handleDeleteRule(rule.id)}
                  className="text-destructive hover:text-destructive/80"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
          {alertRules.length === 0 && (
            <p className="text-center text-muted-foreground py-4">No alert rules configured</p>
          )}
        </div>
      </div>

      {/* Notification Preferences */}
      <div className="card p-6">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="h-5 w-5 text-primary" />
          <h3 className="font-semibold">Notification Preferences</h3>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Sound Notifications</p>
              <p className="text-sm text-muted-foreground">Play a sound when alerts are triggered</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.notifications.soundEnabled}
                onChange={(e) => setSettings({
                  ...settings,
                  notifications: {
                    ...settings.notifications,
                    soundEnabled: e.target.checked
                  }
                })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Email Notifications</p>
              <p className="text-sm text-muted-foreground">Send email alerts (requires configuration)</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.notifications.emailEnabled}
                onChange={(e) => setSettings({
                  ...settings,
                  notifications: {
                    ...settings.notifications,
                    emailEnabled: e.target.checked
                  }
                })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          {settings.notifications.emailEnabled && (
            <div>
              <label className="block text-sm font-medium mb-1">Email Recipients</label>
              <input
                type="text"
                placeholder="email@example.com, another@example.com"
                value={settings.notifications.emailRecipients.join(', ')}
                onChange={(e) => setSettings({
                  ...settings,
                  notifications: {
                    ...settings.notifications,
                    emailRecipients: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                  }
                })}
                className="input w-full"
              />
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Webhook Notifications</p>
              <p className="text-sm text-muted-foreground">Send alerts to a webhook URL</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.notifications.webhookEnabled}
                onChange={(e) => setSettings({
                  ...settings,
                  notifications: {
                    ...settings.notifications,
                    webhookEnabled: e.target.checked
                  }
                })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          {settings.notifications.webhookEnabled && (
            <div>
              <label className="block text-sm font-medium mb-1">Webhook URL</label>
              <input
                type="url"
                placeholder="https://your-webhook-url.com/alerts"
                value={settings.notifications.webhookUrl || ''}
                onChange={(e) => setSettings({
                  ...settings,
                  notifications: {
                    ...settings.notifications,
                    webhookUrl: e.target.value
                  }
                })}
                className="input w-full"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default Settings;
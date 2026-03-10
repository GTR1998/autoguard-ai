import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Copy, Check, AlertCircle, ArrowLeft } from 'lucide-react';
import { createAgent } from '../lib/api';

function AgentRegister() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ name?: string; description?: string }>({});
  const [createdAgent, setCreatedAgent] = useState<{ id: string; apiKey: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  function validateForm(): boolean {
    const newErrors: { name?: string; description?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Name is required';
    } else if (name.length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    } else if (name.length > 100) {
      newErrors.name = 'Name must be less than 100 characters';
    }

    if (!description.trim()) {
      newErrors.description = 'Description is required';
    } else if (description.length < 10) {
      newErrors.description = 'Description must be at least 10 characters';
    } else if (description.length > 500) {
      newErrors.description = 'Description must be less than 500 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    if (!validateForm()) return;

    setLoading(true);
    setError(null);

    const result = await createAgent({ name: name.trim(), description: description.trim() });

    if (result.success && result.data) {
      setCreatedAgent({ 
        id: result.data.id, 
        apiKey: result.data.apiKey,
        name: result.data.name 
      });
    } else {
      setError(result.error || 'Failed to create agent');
    }

    setLoading(false);
  }

  function copyApiKey() {
    if (createdAgent) {
      navigator.clipboard.writeText(createdAgent.apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  if (createdAgent) {
    return (
      <div className="max-w-lg mx-auto">
        <div className="card overflow-hidden">
          {/* Success header */}
          <div className="p-8 text-center bg-gradient-to-b from-green-50 to-background">
            <div className="p-4 bg-green-100 rounded-full w-fit mx-auto mb-4 animate-bounce">
              <Shield className="h-10 w-10 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Agent Registered!</h2>
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">{createdAgent.name}</span> has been created successfully.
            </p>
          </div>

          {/* API Key section */}
          <div className="p-6 border-t border-b bg-muted/30">
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium">API Key</label>
              <span className="text-xs text-muted-foreground">Save this key - it won't be shown again</span>
            </div>
            <div className="flex gap-2">
              <code className="flex-1 p-3 bg-muted rounded-md font-mono text-sm break-all border">
                {createdAgent.apiKey}
              </code>
              <button
                onClick={copyApiKey}
                className={`btn ${copied ? 'btn-primary' : 'btn-outline'} px-4 shrink-0`}
                title="Copy to clipboard"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 mr-1" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-1" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Usage example */}
          <div className="p-6 border-b">
            <h3 className="font-medium mb-2">Quick Start</h3>
            <p className="text-sm text-muted-foreground mb-3">
              Use this API key to send behavior logs from your agent:
            </p>
            <pre className="p-3 bg-muted rounded-md text-xs overflow-x-auto">
{`curl -X POST http://localhost:3000/api/logs \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${createdAgent.apiKey}" \\
  -d '{"action": "data_access", "description": "Accessed user data", "riskScore": 25}'`}
            </pre>
          </div>

          {/* Actions */}
          <div className="p-6 flex gap-3">
            <button
              onClick={() => {
                setCreatedAgent(null);
                setName('');
                setDescription('');
                setErrors({});
              }}
              className="btn btn-outline flex-1"
            >
              Register Another
            </button>
            <button
              onClick={() => navigate(`/agent/${createdAgent.id}`)}
              className="btn btn-primary flex-1"
            >
              View Agent
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto">
      <button
        onClick={() => navigate('/dashboard')}
        className="flex items-center gap-1 text-muted-foreground hover:text-foreground mb-6 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </button>

      <h2 className="text-2xl font-bold mb-2">Register New Agent</h2>
      <p className="text-muted-foreground mb-6">
        Create a new AI agent to monitor for safety and compliance.
      </p>

      <div className="card p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-destructive/10 text-destructive rounded-md text-sm animate-in fade-in slide-in-from-top-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label htmlFor="name" className="text-sm font-medium mb-2 block">
              Agent Name <span className="text-destructive">*</span>
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={e => {
                setName(e.target.value);
                if (errors.name) setErrors(prev => ({ ...prev, name: undefined }));
              }}
              placeholder="e.g., Customer Service Bot"
              className={`input ${errors.name ? 'border-destructive focus:ring-destructive' : ''}`}
              disabled={loading}
            />
            {errors.name && (
              <p className="text-sm text-destructive mt-1">{errors.name}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {name.length}/100 characters
            </p>
          </div>

          <div>
            <label htmlFor="description" className="text-sm font-medium mb-2 block">
              Description <span className="text-destructive">*</span>
            </label>
            <textarea
              id="description"
              value={description}
              onChange={e => {
                setDescription(e.target.value);
                if (errors.description) setErrors(prev => ({ ...prev, description: undefined }));
              }}
              placeholder="Describe what this agent does, its capabilities, and any potential risks..."
              className={`input min-h-[120px] ${errors.description ? 'border-destructive focus:ring-destructive' : ''}`}
              disabled={loading}
            />
            {errors.description && (
              <p className="text-sm text-destructive mt-1">{errors.description}</p>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              {description.length}/500 characters
            </p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <Activity className="h-4 w-4 animate-spin" />
                Registering...
              </span>
            ) : (
              <>
                <Shield className="h-4 w-4 mr-2" />
                Register Agent
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

function Activity({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" opacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
    </svg>
  );
}

export default AgentRegister;
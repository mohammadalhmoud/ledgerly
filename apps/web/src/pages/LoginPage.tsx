import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Field, Input } from '../components/ui/input';
import { defaultOrganizationId, useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(`/app/${defaultOrganizationId(user)}/dashboard`, { replace: true });
    }
  }, [user, navigate]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const profile = await login(email, password);
      navigate(`/app/${defaultOrganizationId(profile)}/dashboard`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not sign in');
    } finally {
      setLoading(false);
    }
  };

  const demo = async () => {
    setDemoLoading(true);
    try {
      const profile = await login('demo@ledgerly.dev', 'demo1234');
      navigate(`/app/${defaultOrganizationId(profile)}/dashboard`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not open the demo');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <AuthShell
      heading="Welcome back."
      subheading="Sign in to pick up where your books left off."
      footer={
        <>
          New to Ledgerly?{' '}
          <Link to="/register" className="font-medium text-brand-700 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email address">
          <Input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
          />
        </Field>
        <Field label="Password">
          <div className="relative">
            <Input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((show) => !show)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-300 transition hover:text-ink-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>

        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Sign in
        </Button>
      </form>

      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-line" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-300">
          or
        </span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <Button
        variant="secondary"
        className="w-full"
        size="lg"
        onClick={demo}
        disabled={demoLoading}
      >
        {demoLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Continue with demo data
      </Button>

      <p className="mt-5 rounded-lg border border-line bg-white/70 px-3 py-2.5 text-center text-[11px] leading-relaxed text-ink-400">
        Demo credentials: <span className="font-medium text-ink-600">demo@ledgerly.dev</span> /{' '}
        <span className="font-medium text-ink-600">demo1234</span>
      </p>
    </AuthShell>
  );
}

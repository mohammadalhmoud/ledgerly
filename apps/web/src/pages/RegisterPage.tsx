import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui/button';
import { Field, Input } from '../components/ui/input';
import { defaultOrganizationId, useAuth } from '../context/AuthContext';

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    organizationName: '',
    email: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(`/app/${defaultOrganizationId(user)}/dashboard`, { replace: true });
    }
  }, [user, navigate]);

  const update = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    setLoading(true);
    try {
      const profile = await register(form);
      toast.success('Your books are ready');
      navigate(`/app/${defaultOrganizationId(profile)}/dashboard`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create your account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      heading="Start your books."
      subheading="Create an organization with a ready-made chart of accounts."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-brand-700 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your name">
          <Input
            value={form.name}
            onChange={update('name')}
            placeholder="Amina Yusuf"
            autoComplete="name"
            required
          />
        </Field>
        <Field label="Organization name" hint="You can invite your team after signing up.">
          <Input
            value={form.organizationName}
            onChange={update('organizationName')}
            placeholder="Northwind Studio"
            required
          />
        </Field>
        <Field label="Work email">
          <Input
            type="email"
            value={form.email}
            onChange={update('email')}
            placeholder="you@company.com"
            autoComplete="email"
            required
          />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <div className="relative">
            <Input
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={update('password')}
              placeholder="••••••••"
              autoComplete="new-password"
              minLength={8}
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
          Create my books
        </Button>
      </form>
      <p className="mt-4 text-center text-[11px] leading-relaxed text-ink-300">
        By creating an account you agree to keep your own backups. Ledgerly is self-hostable and
        open source.
      </p>
    </AuthShell>
  );
}

import { Link } from 'react-router-dom';
import { Logo } from '../components/logo';
import { Button } from '../components/ui/button';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
      <Logo />
      <p className="mt-10 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
        404
      </p>
      <h1 className="mt-2 font-display text-4xl text-ink-900">This page is off the books.</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-400">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to home</Button>
      </Link>
    </div>
  );
}

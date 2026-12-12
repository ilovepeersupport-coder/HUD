import { HudLoginForm } from '@/components/auth/HudLoginForm';
import { isGitHubOAuthConfigured } from '@/lib/auth/github-oauth';

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = typeof params.next === 'string' ? params.next : '/';
  const githubOAuthEnabled = isGitHubOAuthConfigured();

  return <HudLoginForm nextPath={nextPath} githubOAuthEnabled={githubOAuthEnabled} />;
}

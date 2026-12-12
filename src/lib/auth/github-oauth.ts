import { ALLOWED_GITHUB_USERNAME } from './types';

/**
 * Milestone 2 extension point for single-user GitHub OAuth.
 *
 * When GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET are added,
 * the OAuth callback route can exchange the code, fetch `/user`, verify
 * `assertAllowedGitHubUser(profile.login)`, and issue the exact same
 * HMAC-signed `hud_session` cookie via `createSessionToken({ provider: 'github' })`.
 */
export interface GitHubOAuthConfig {
  enabled: boolean;
  allowedUsername: string;
  authorizeUrl: string;
}

export function isGitHubOAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_OAUTH_CLIENT_ID?.trim() &&
      process.env.GITHUB_OAUTH_CLIENT_SECRET?.trim(),
  );
}

export function assertAllowedGitHubUser(login: string): boolean {
  return login.trim().toLowerCase() === ALLOWED_GITHUB_USERNAME.toLowerCase();
}

export function getGitHubOAuthConfig(): GitHubOAuthConfig {
  return {
    enabled: isGitHubOAuthConfigured(),
    allowedUsername: ALLOWED_GITHUB_USERNAME,
    authorizeUrl: 'https://github.com/login/oauth/authorize',
  };
}

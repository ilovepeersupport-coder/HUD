export const ALLOWED_GITHUB_USERNAME = 'ilovepeersupport-coder';
export const OPERATOR_DISPLAY_NAME = 'Jeffrey Goldner';
export const SESSION_COOKIE_NAME = 'hud_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export type AuthProviderId = 'password' | 'github';

export interface AuthSession {
  sub: string;
  username: string;
  displayName: string;
  provider: AuthProviderId;
  iat: number;
  exp: number;
}

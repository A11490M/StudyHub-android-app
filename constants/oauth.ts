// Cleaned up — Manus OAuth system removed. Firebase handles all auth.
// Only keeping getApiBaseUrl which is used by trpc stub.

export function getApiBaseUrl(): string {
  return "";
}

// These were used by Manus auth — now stubs to avoid import errors
export const OAUTH_PORTAL_URL = "";
export const OAUTH_SERVER_URL = "";
export const APP_ID = "";
export const OWNER_OPEN_ID = "";
export const OWNER_NAME = "";
export const API_BASE_URL = "";
export const SESSION_TOKEN_KEY = "studyhub_session";
export const USER_INFO_KEY = "studyhub_user_info";
export const getRedirectUri = () => "";
export const getLoginUrl = () => "";
export const startOAuthLogin = async () => null;

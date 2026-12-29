interface ImportMetaEnv {
  readonly VITE_USER_POOL_ID: string;
  readonly VITE_CLIENT_ID: string;
  /** Set only locally, to reach the emulator. Empty means Cognito itself. */
  readonly VITE_COGNITO_ENDPOINT?: string;
  readonly VITE_REGISTRY_URL: string;
}

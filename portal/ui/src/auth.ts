import { Amplify } from "aws-amplify";
import { fetchAuthSession } from "aws-amplify/auth";

const env = import.meta.env;

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: env.VITE_USER_POOL_ID,
      userPoolClientId: env.VITE_CLIENT_ID,
      loginWith: { email: true },
      ...(env.VITE_COGNITO_ENDPOINT && { userPoolEndpoint: env.VITE_COGNITO_ENDPOINT }),
    },
  },
});

/** The access token, refreshed when it has expired. `fresh` also picks up groups given since sign-in. */
export async function getToken(fresh = false): Promise<string> {
  const token = (await fetchAuthSession({ forceRefresh: fresh })).tokens?.accessToken;
  if (!token) throw new Error("You are signed out. Reload the page to sign in again.");
  return token.toString();
}

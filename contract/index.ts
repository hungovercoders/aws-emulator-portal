/**
 * The whole agreement between the portal and the products. Everything else about
 * a product is its own business. A change here affects every team, so make few.
 */

/** What the portal gives a product's UI, which exposes a React component as "./App". */
export interface PortalProps {
  /** A current access token for calling the product's API. Ask each time: it is refreshed as needed. */
  getToken: () => Promise<string>;
  user: { email: string };
}

/** What a product's UI writes to the registry when it deploys, and the portal reads. */
export interface RegistryEntry {
  /** Also the Cognito group whose members may use the product. */
  id: string;
  title: string;
  description: string;
  icon: string;
  /** Where the UI's remoteEntry.js is. */
  entry: string;
  version: string;
  deployed_at: string;
}

/** The Cognito groups in a token's claims. API Gateway hands a list over as text: `[a b]` on AWS, `["a","b"]` on the emulator. */
export function groupsIn(claims: Record<string, unknown> | undefined): string[] {
  const value = claims?.["cognito:groups"];
  if (Array.isArray(value)) return value.map(String);
  return typeof value === "string" ? value.replace(/^\[|\]$|"/g, "").split(/[\s,]+/).filter(Boolean) : [];
}

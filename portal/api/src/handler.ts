import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { groupsIn, type RegistryEntry } from "../../../contract/index.ts";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const json = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});

/** The products the caller may use. Leaving one out only hides it: each product's API refuses for itself. */
export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.routeKey === "GET /health") return json(200, { status: "ok" });

  const groups = groupsIn(event.requestContext.authorizer?.jwt?.claims);
  const { Items = [] } = await db.send(new ScanCommand({ TableName: process.env.TABLE_NAME }));
  const apps = (Items as RegistryEntry[]).filter(({ id }) => groups.includes(id)).sort((a, b) => a.title.localeCompare(b.title));
  return json(200, { apps });
}

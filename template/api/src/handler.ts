import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { groupsIn } from "../../../../contract/index.ts";
import { parseItem } from "./item.ts";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TableName = process.env.TABLE_NAME;

const json = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export async function handler(event: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.routeKey === "GET /health") return json(200, { status: "ok" });

  // API Gateway has proved who is calling; this decides whether they may.
  if (!groupsIn(event.requestContext.authorizer?.jwt?.claims).includes("__id__")) return json(403, { message: "You do not have access to __Title__" });

  switch (event.routeKey) {
    case "GET /__items__": {
      const { Items = [] } = await db.send(new ScanCommand({ TableName }));
      return json(200, { items: Items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))) });
    }
    case "POST /__items__": {
      const parsed = parseItem(event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString() : event.body);
      if ("error" in parsed) return json(400, { message: parsed.error });
      const item = { id: randomUUID(), ...parsed.item, created_at: new Date().toISOString() };
      await db.send(new PutCommand({ TableName, Item: item }));
      return json(201, item);
    }
    case "DELETE /__items__/{id}": {
      await db.send(new DeleteCommand({ TableName, Key: { id: event.pathParameters?.id } }));
      return { statusCode: 204 };
    }
    default:
      return json(404, { message: "Not found" });
  }
}

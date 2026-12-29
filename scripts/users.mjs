// People and the products they may use. Works on the local stack, or on AWS with --aws:
//   node scripts/users.mjs add <email> <password> [product...]
//   node scripts/users.mjs grant|revoke <email> <product>
//   node scripts/users.mjs list
import {
  AdminAddUserToGroupCommand, AdminCreateUserCommand, AdminListGroupsForUserCommand, AdminRemoveUserFromGroupCommand,
  AdminSetUserPasswordCommand, CognitoIdentityProviderClient, ListUserPoolsCommand, ListUsersCommand,
} from "@aws-sdk/client-cognito-identity-provider";

const args = process.argv.slice(2);
const aws = args.includes("--aws");
const [action, Username, ...rest] = args.filter((arg) => arg !== "--aws");
if (aws === Boolean(process.env.AWS_ENDPOINT_URL)) {
  console.error(aws ? "AWS_ENDPOINT_URL is set, so this would not go to AWS. Unset it first." : "Start the local stack with `task up` first");
  process.exit(1);
}

const cognito = new CognitoIdentityProviderClient({ region: "us-east-1" });
const { UserPools = [] } = await cognito.send(new ListUserPoolsCommand({ MaxResults: 60 }));
const UserPoolId = UserPools.find(({ Name }) => Name === "portal-demo")?.Id;

const actions = {
  async add([password, ...products]) {
    await cognito.send(new AdminCreateUserCommand({ UserPoolId, Username, MessageAction: "SUPPRESS", UserAttributes: [{ Name: "email", Value: Username }, { Name: "email_verified", Value: "true" }] }));
    await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId, Username, Password: password, Permanent: true }));
    for (const product of products) await actions.grant([product]);
  },
  grant: ([GroupName]) => cognito.send(new AdminAddUserToGroupCommand({ UserPoolId, Username, GroupName })),
  revoke: ([GroupName]) => cognito.send(new AdminRemoveUserFromGroupCommand({ UserPoolId, Username, GroupName })),
  async list() {
    const { Users = [] } = await cognito.send(new ListUsersCommand({ UserPoolId }));
    for (const user of Users) {
      const { Groups = [] } = await cognito.send(new AdminListGroupsForUserCommand({ UserPoolId, Username: user.Username }));
      const email = user.Attributes.find(({ Name }) => Name === "email")?.Value;
      console.log(`${email}: ${Groups.map(({ GroupName }) => GroupName).sort().join(", ") || "nothing"}`);
    }
  },
};

if (!UserPoolId || !actions[action] || (action !== "list" && (!Username || rest.length === 0))) {
  console.error(UserPoolId ? "Usage: task grant -- <email> <product>, task revoke -- <email> <product>, or task users" : "There is no portal here yet: deploy it first");
  process.exit(1);
}
try {
  await actions[action](rest);
  if (action !== "list") console.log(`${action}: ${Username} ${action === "add" ? rest.slice(1).join(", ") : rest[0]}`);
} catch (error) {
  console.error(`${error.name}: ${error.message}`);
  process.exit(1);
}

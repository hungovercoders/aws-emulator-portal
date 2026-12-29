# aws-emulator-portal

A portal made of parts that deploy on their own, instead of one big app.

Three products each have their own API and their own UI. A portal signs people
in with Cognito and shows them the products they may use. Each of the seven
parts is deployed separately, and the portal finds the products when the page
loads. All of it runs on your machine, on
[AWS Emulator](https://github.com/aws/aws-emulator), with no AWS account.

![The portal with the Cellar product open](docs/portal.png)

## Run it

You need [mise](https://mise.jdx.dev), which installs Node, Task and Terraform.
On macOS you also need Docker running, because AWS Emulator is a Linux program.

```sh
mise trust && mise install
task install   # npm packages and the emulator: a 375 MB download, 1.7 GB on disk
task up
```

Open <http://localhost:8080> in Chrome, Edge or Firefox. Both passwords are
`Hungover-Coder-1`:

| Sign in as | To see |
| --- | --- |
| `alex@example.com` | All three products |
| `sam@example.com` | Tasting only |

`Ctrl-C` stops everything. The emulator keeps nothing, so each run starts empty.

## The demo

Leave `task up` running and use a second terminal. Reload the page after each step.

**1. Change one UI.** Edit the heading in `products/cellar/ui/src/App.tsx`, then:

```sh
task deploy -- cellar-ui
```

Only Cellar changes. The line at the bottom of the page shows each UI's
version, when it was deployed and where it came from.

**2. Take one away.** The others carry on, and the portal is not redeployed:

```sh
task remove -- rota-ui
task deploy -- rota-ui     # and back again
```

**3. Add a fourth product**, which the portal has never heard of:

```sh
task new -- events
task deploy -- events-api events-ui
task grant -- alex@example.com events
```

It has its own API, table, UI and pipelines. Make it yours in `products/events/`.

**4. Change who can use what.**

```sh
task grant -- sam@example.com cellar
task revoke -- sam@example.com cellar
```

An API goes on accepting a token issued before `revoke` until it expires,
within the hour.

**5. Move one UI to another cloud** (optional). This needs a Cloudflare account,
free is enough, and puts the UI's files on a public address:

```sh
npx cf@1.4.0 auth login                    # once
task deploy:cloudflare -- rota-ui
```

Rota now comes from `workers.dev`, as the line at the bottom of its page shows.
Its API, the sign-in and the other products stay where they were, and the
portal is not redeployed: all it knows of a UI is an address. To move it back
and delete what is on Cloudflare:

```sh
task deploy -- rota-ui
task remove:cloudflare -- rota-ui
```

If your login has several Cloudflare accounts, set `CLOUDFLARE_ACCOUNT_ID` to
the one to use. `cf` sends usage data to Cloudflare unless `DO_NOT_TRACK=1` is set.

## How it fits together

```mermaid
flowchart TB
  subgraph portal["portal: one deployable"]
    shell["Portal page"]
    registry["Registry API and table"]
    cognito["Cognito"]
  end
  subgraph product["each product: two deployables"]
    ui["UI"]
    api["API and table"]
  end
  shell -->|"1. sign in"| cognito
  shell -->|"2. which products do I have?"| registry
  shell -->|"3. load the UI from its own address"| ui
  ui -->|"4. call with the person's token"| api
  ui -.->|"registers itself when deployed"| registry
```

- **Slotting in.** Each UI is a [Module Federation](https://module-federation.io)
  remote on its own Amplify Hosting site. It runs inside the portal's page,
  sharing one copy of React. If it fails to load, only its own space says so.
- **Finding products.** Deploying a UI writes a row to the registry. The portal's
  code and Terraform name no product.
- **Access.** Each product has a Cognito group. The registry lists only the
  products a person has, but that is for tidiness: it is each API that refuses
  anyone outside its group.
- **Sharing settings.** The portal publishes what products need, such as the user
  pool, in Parameter Store. No part reads another's Terraform state.

What the parts still share, on purpose:

| Shared | Why it matters |
| --- | --- |
| `contract/` | What the portal gives a UI, and what a UI registers. Changing it affects everyone |
| React's major version | One copy serves the whole page, so upgrades to a new major are agreed |
| `modules/` | The Terraform each API and each UI is built from |

## Where things are

```
portal/{api,ui,infra}         the portal: registry, page, Cognito
products/<name>/api           one API: src/, and infra/ with its own state
products/<name>/ui            one UI: src/, infra/, and portal.json for its card
template/                     what task new copies
contract/  modules/           what is shared
scripts/deploy.mjs            deploys a unit, locally or to AWS
scripts/edge.mjs              locally, gives each part an address of its own
.github/workflows/            a pipeline for each unit, run when its files change
```

This is one repository so that it is easy to try. Nothing in a product reaches
into another, so each could move to a repository of its own, taking `contract/`
and `modules/` as versioned packages.

## Test it

```sh
task ci                    # everything
task check -- cellar-api   # one unit: types and unit tests, in seconds
task test                  # all together, in a browser, on a fresh emulator
```

`task test` needs a browser once: `npx playwright install chromium`. Stop
`task up` first, as both use the same ports. The browser tests deploy a UI on
its own, break one, and add and remove a fourth product.

## Deploy it to AWS

This creates real resources in the account your AWS credentials point to. Each
unit shows its plan and waits for your yes.

```sh
task deploy:aws -- portal                  # first: everything else needs it
task deploy:aws -- cellar-api cellar-ui    # then any, in any order; an API before its UI
task users:aws -- add me@example.com '<password>' cellar
```

`task remove:aws -- <unit>...` deletes units and their data. Remove the portal last.

A UI on AWS can be served from Cloudflare too:
`task deploy:aws -- --cloudflare rota-ui`. The pipelines always
deploy to Amplify, so its next one moves it back.

To let the pipelines deploy, set two repository variables on GitHub:
`AWS_ROLE_ARN`, a role that trusts GitHub's OIDC provider, and
`TF_STATE_BUCKET`, an S3 bucket for Terraform's state. Until then they only
check. Use the same `TF_STATE_BUCKET` in your shell if you also deploy by hand.

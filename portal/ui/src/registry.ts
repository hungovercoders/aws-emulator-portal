import { loadRemote, registerRemotes } from "@module-federation/runtime";
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import type { PortalProps, RegistryEntry } from "../../../contract/index.ts";
import { getToken } from "./auth";

export interface App extends RegistryEntry {
  Component: LazyExoticComponent<ComponentType<PortalProps>>;
}

/** Ask the registry which products this person has, and get each ready to load when it is opened. */
export async function loadApps(): Promise<App[]> {
  const response = await fetch(`${import.meta.env.VITE_REGISTRY_URL}/apps`, { headers: { authorization: `Bearer ${await getToken(true)}` } });
  if (!response.ok) throw new Error(`The registry answered ${response.status}`);
  const { apps } = (await response.json()) as { apps: RegistryEntry[] };

  registerRemotes(apps.map(({ id, entry, deployed_at }) => ({ name: id, entry: `${entry}?v=${encodeURIComponent(deployed_at)}`, type: "module" as const })));
  return apps.map((app) => ({
    ...app,
    Component: lazy(async () => {
      const module = await loadRemote<{ default: ComponentType<PortalProps> }>(`${app.id}/App`);
      if (!module) throw new Error(`${app.title} exposes no App`);
      return module;
    }),
  }));
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Authenticator } from "@aws-amplify/ui-react";
import "@aws-amplify/ui-react/styles.css";
import "./auth";
import { Portal } from "./Portal";
import "./portal.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Authenticator hideSignUp components={{ Header: () => <h1 className="portal-welcome">Pub portal</h1> }}>
      {({ signOut, user }) => <Portal key={user?.userId} fallbackEmail={user?.signInDetails?.loginId} onSignOut={() => signOut?.()} />}
    </Authenticator>
  </StrictMode>,
);

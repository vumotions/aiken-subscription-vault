"use client";

import { useEffect } from "react";
import { MeshProvider, useWallet } from "@meshsdk/react";

/** Mesh saves the last wallet to localStorage on connect(name, true), but
 *  only restores it when the store's persistSession flag is on — and it
 *  defaults to off, so every reload dropped the connection. Turning it on
 *  once at startup makes the previously authorised wallet reconnect
 *  silently (no prompt, since the site is already authorised). */
function RestoreWalletSession() {
  const { setPersist } = useWallet();
  useEffect(() => {
    setPersist(true);
  }, [setPersist]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MeshProvider>
      <RestoreWalletSession />
      {children}
    </MeshProvider>
  );
}

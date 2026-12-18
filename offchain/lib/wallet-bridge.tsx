"use client";

// Loaded lazily by wallet.tsx: owns MeshProvider and mirrors its state up.

import { useEffect } from "react";
import { MeshProvider, useWallet, useWalletList } from "@meshsdk/react";
import type { WalletList } from "./wallet";

type Publish = (s: ReturnType<typeof useWallet>, l: WalletList) => void;

function Mirror({ onChange }: { onChange: Publish }) {
  const w = useWallet();
  const list = useWalletList();
  const { setPersist } = w;
  // Mesh saves the last wallet on connect(name, true) but only restores it
  // when persistSession is on, which defaults to off — so every reload
  // dropped the connection. Turning it on makes the authorised wallet
  // reconnect silently.
  useEffect(() => {
    setPersist(true);
  }, [setPersist]);
  useEffect(() => {
    onChange(w, list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.connected, w.connecting, w.name, w.wallet, w.error, list, onChange]);
  return null;
}

export default function WalletBridge({ onChange }: { onChange: Publish }) {
  return (
    <MeshProvider>
      <Mirror onChange={onChange} />
    </MeshProvider>
  );
}

"use client";

// The page's own wallet context. Mesh (and the Cardano serialization stack it
// pulls in: libsodium, CSL, the tx builder) weighs ~8 MB gzipped. Mounting
// MeshProvider at the root made every byte of it a prerequisite for
// hydration, so on a slow link nothing on the page — buttons, the footer 3D,
// the search dialog — responded until the whole bundle had arrived.
//
// Instead the page reads this light context, and MeshProvider loads in the
// background (wallet-bridge.tsx) and mirrors its state up here once ready.
// Calls issued before that (a fast click on Connect) wait for the bridge.

import dynamic from "next/dynamic";
import { createContext, memo, useCallback, useContext, useState, type ReactNode } from "react";
import type { useWallet as useMeshWallet, useWalletList as useMeshWalletList } from "@meshsdk/react";

type MeshWalletState = ReturnType<typeof useMeshWallet>;
export type WalletList = ReturnType<typeof useMeshWalletList>;
/** Mesh's wallet state plus `ready`: false until the Mesh bundle has loaded. */
export type WalletState = MeshWalletState & { ready: boolean };

let resolveMesh: (s: MeshWalletState) => void = () => {};
const meshLoaded = new Promise<MeshWalletState>((r) => (resolveMesh = r));
// Latest live state, so a call made through the idle stand-in reaches the
// real store rather than a stale closure.
const live: { current: MeshWalletState | null } = { current: null };

const IDLE = {
  ready: false,
  name: undefined,
  connecting: false,
  connected: false,
  wallet: undefined,
  error: undefined,
  connect: async (walletName: string, persist?: boolean) => {
    await meshLoaded;
    return live.current!.connect(walletName, persist);
  },
  disconnect: () => live.current?.disconnect(),
  setPersist: (p: boolean) => live.current?.setPersist(p),
} as unknown as WalletState;

const WalletContext = createContext<{ state: WalletState; list: WalletList }>({ state: IDLE, list: [] });

const WalletBridge = dynamic(() => import("./wallet-bridge"), { ssr: false });
// Memoised so a context update up here doesn't re-render the bridge (which
// would re-publish a fresh state object and loop).
const Bridge = memo(function Bridge({ onChange }: { onChange: (s: MeshWalletState, l: WalletList) => void }) {
  return <WalletBridge onChange={onChange} />;
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<{ state: WalletState; list: WalletList }>({ state: IDLE, list: [] });
  const onChange = useCallback((s: MeshWalletState, list: WalletList) => {
    live.current = s;
    resolveMesh(s);
    setValue({ state: { ...s, ready: true }, list });
  }, []);
  return (
    <WalletContext.Provider value={value}>
      <Bridge onChange={onChange} />
      {children}
    </WalletContext.Provider>
  );
}

export const useWallet = (): WalletState => useContext(WalletContext).state;
export const useWalletList = (): WalletList => useContext(WalletContext).list;

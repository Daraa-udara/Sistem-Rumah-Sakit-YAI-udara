"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { signInWithPopup, signOut as firebaseSignOut } from "firebase/auth";
import {
  createGoogleAuthProvider,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "@/lib/firebase";
import { rewindBridge } from "@/lib/rewind/bridge";
import { guardianBridge } from "@/lib/guardian/bridge";
import { oracleBridge } from "@/lib/oracle/bridge";
import { emergencyBridge } from "@/lib/emergency/bridge";
import { isHospitalSandboxEnabled } from "@/lib/sandbox/config";
import { useSandboxStore } from "@/lib/sandbox/useSandboxStore";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import { isAcademyEnabled } from "@/lib/academy/config";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";
import { useSuiteWorkspaceStore } from "@/lib/suite/useSuiteWorkspaceStore";

export interface ClinicianUser {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  mode: "firebase" | "demo";
}

interface AuthContextValue {
  user: ClinicianUser | null;
  authenticated: boolean;
  loading: boolean;
  firebaseReady: boolean;
  signInWithGoogle: (callbackUrl?: string) => Promise<{ ok: boolean; error?: string }>;
  signInDemo: (callbackUrl?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  authenticated: false,
  loading: true,
  firebaseReady: false,
  signInWithGoogle: async () => ({ ok: false }),
  signInDemo: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<ClinicianUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          authenticated: boolean;
          user: ClinicianUser | null;
        };
        if (data.authenticated && data.user) {
          setUser(data.user);
        }
      }
    } catch {
      /* offline or local */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const signInDemo = useCallback(
    async (callbackUrl = "/dashboard") => {
      try {
        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "demo" }),
        });
        if (res.ok) {
          const data = (await res.json()) as { user: ClinicianUser };
          setUser(data.user);
        } else {
          setUser({
            sub: "demo-frontdesk-lead",
            email: "triage.lead@watchguard.hospital",
            name: "Dr. Ardi Pratama (Demo)",
            mode: "demo",
          });
        }
      } catch {
        setUser({
          sub: "demo-frontdesk-lead",
          email: "triage.lead@watchguard.hospital",
          name: "Dr. Ardi Pratama (Demo)",
          mode: "demo",
        });
      }
      router.push(callbackUrl);
    },
    [router],
  );

  const signInWithGoogle = useCallback(
    async (callbackUrl = "/dashboard"): Promise<{ ok: boolean; error?: string }> => {
      const auth = getFirebaseAuth();
      if (!auth || !isFirebaseConfigured) {
        await signInDemo(callbackUrl);
        return { ok: true };
      }
      try {
        const provider = createGoogleAuthProvider();
        const result = await signInWithPopup(auth, provider);
        const fbUser = result.user;
        const payload: ClinicianUser = {
          sub: fbUser.uid,
          email: fbUser.email || `${fbUser.uid}@watchguard.hospital`,
          name: fbUser.displayName || fbUser.email || "Frontdesk Clinician",
          picture: fbUser.photoURL || undefined,
          mode: "firebase",
        };
        await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "firebase", user: payload }),
        }).catch(() => {});
        setUser(payload);
        router.push(callbackUrl);
        return { ok: true };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Google sign-in popup was cancelled.";
        return { ok: false, error: msg };
      }
    },
    [router, signInDemo],
  );

  const signOut = useCallback(async () => {
    rewindBridge.clearSession();
    guardianBridge.clearSession();
    oracleBridge.clearAllSessions();
    emergencyBridge.clearSession();
    if (isHospitalSandboxEnabled()) {
      useSandboxStore.getState().resetSession();
    }
    if (isSilentSosEnabled()) {
      void useSosStaffStore.getState().signOutSosStaff();
    }
    if (isAcademyEnabled()) {
      useAcademyStore.getState().resetSession();
    }
    useSuiteWorkspaceStore.getState().resetSession();
    const auth = getFirebaseAuth();
    if (auth) await firebaseSignOut(auth).catch(() => {});
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.push("/");
  }, [router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authenticated: Boolean(user),
        loading,
        firebaseReady: isFirebaseConfigured,
        signInWithGoogle,
        signInDemo,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile as updateFirebaseProfile,
} from "firebase/auth";
import { auth, googleProvider } from "../firebase";
import api from "../api/client";

const AuthContext = createContext(null);

function readableError(error, fallback) {
  const code = error?.code;
  const messages = {
    "auth/email-already-in-use": "An account already exists with this email.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password":
      "Choose a stronger password with at least 6 characters.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/user-not-found": "No account was found with this email.",
    "auth/wrong-password": "The email or password is incorrect.",
    "auth/popup-blocked":
      "Popup was blocked by the browser. Redirecting to Google Sign-In...",
    "auth/popup-closed-by-user":
      "The Google sign-in window was closed before completion.",
    "auth/cancelled-popup-request":
      "Google sign-in was cancelled. Please try again.",
    "auth/network-request-failed":
      "Network error reaching Firebase. Disable blocking extensions on localhost or try Edge/Incognito.",
  };
  return (
    messages[code] ||
    error?.response?.data?.detail ||
    error?.response?.data?.error?.message ||
    error?.message ||
    fallback
  );
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const cached = localStorage.getItem("ql_user");
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [activeRole, setActiveRole] = useState(
    () => localStorage.getItem("ql_active_role") || "customer",
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const syncInFlightRef = useRef(null);
  const googleInFlightRef = useRef(null);
  const registeringRef = useRef(false);

  const syncFirebaseUser = async (firebaseUser, extra = {}) => {
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    const task = (async () => {
      const idToken = await firebaseUser.getIdToken();
      const { data } = await api.post("/api/v1/auth/firebase/", {
        id_token: idToken,
      });
      const profile = data.user || data.profile || data;

      const resolvedRole =
        profile.is_superuser || profile.is_staff || profile.role === "admin"
          ? "admin"
          : profile.role || "customer";

      let organizations = Array.isArray(profile.organizations)
        ? profile.organizations
        : [];

      if (!Array.isArray(profile.organizations) && resolvedRole !== "admin") {
        try {
          const orgRes = await api.get("/api/v1/manage/organizations/");
          const list = Array.isArray(orgRes.data)
            ? orgRes.data
            : orgRes.data?.results || [];
          if (list.length > 0) {
            organizations = list;
          }
        } catch {
          // User does not manage any organizations yet
        }
      }

      const merged = {
        ...profile,
        organizations,
        email: profile.email || firebaseUser.email,
        full_name:
          profile.full_name ||
          extra.full_name ||
          firebaseUser.displayName ||
          "",
        photo_url:
          profile.photo_url ||
          profile.avatar_url ||
          firebaseUser.photoURL ||
          "",
        firebase_uid: firebaseUser.uid,
        role: resolvedRole,
      };

      const prevCached = (() => {
        try {
          return JSON.parse(localStorage.getItem("ql_user") || "null");
        } catch {
          return null;
        }
      })();
      const isDifferentUser =
        prevCached?.email &&
        prevCached.email.toLowerCase() !== (merged.email || "").toLowerCase();

      const storedRole = localStorage.getItem("ql_active_role");
      const nextRole =
        extra.freshLogin || isDifferentUser || !storedRole
          ? resolvedRole === "admin"
            ? "admin"
            : resolvedRole === "worker"
              ? "worker"
              : "customer"
          : storedRole;

      localStorage.setItem("ql_user", JSON.stringify(merged));
      localStorage.setItem("ql_active_role", nextRole);
      setUser(merged);
      setActiveRole(nextRole);
      setError(null);
      return merged;
    })();

    syncInFlightRef.current = task;
    try {
      return await task;
    } finally {
      syncInFlightRef.current = null;
    }
  };

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return undefined;
    }

    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          return syncFirebaseUser(result.user, { freshLogin: true });
        }
        return null;
      })
      .catch((err) => {
        if (err?.code) {
          setError(readableError(err, "Google sign-in failed."));
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        localStorage.removeItem("ql_user");
        setUser(null);
        setLoading(false);
        return;
      }

      if (registeringRef.current) {
        return;
      }

      try {
        await syncFirebaseUser(firebaseUser);
      } catch (syncError) {
        console.error("QueueLess profile sync failed:", syncError);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const loginWithEmail = async (email, password) => {
    setError(null);
    if (!auth) {
      throw new Error(
        "Firebase is not configured. Add your Firebase settings to the frontend .env file.",
      );
    }
    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      return await syncFirebaseUser(credential.user, { freshLogin: true });
    } catch (err) {
      const message = readableError(
        err,
        "Unable to sign in. Please try again.",
      );
      setError(message);
      throw new Error(message);
    }
  };

  const registerWithEmail = async (payload) => {
    setError(null);
    if (!auth) {
      throw new Error(
        "Firebase is not configured. Add your Firebase settings to the frontend .env file.",
      );
    }

    registeringRef.current = true;
    try {
      const credential = await createUserWithEmailAndPassword(
        auth,
        payload.email.trim(),
        payload.password,
      );
      const fullName = [payload.first_name, payload.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();
      if (fullName) {
        await updateFirebaseProfile(credential.user, { displayName: fullName });
      }
      return await syncFirebaseUser(credential.user, {
        full_name: fullName,
        freshLogin: true,
      });
    } catch (err) {
      const message = readableError(
        err,
        "Registration failed. Please check your details.",
      );
      setError(message);
      throw new Error(message);
    } finally {
      registeringRef.current = false;
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setError(null);
    if (!auth) {
      throw new Error(
        "Firebase is not configured. Add your Firebase settings to the frontend .env file.",
      );
    }
    if (googleInFlightRef.current) {
      return googleInFlightRef.current;
    }

    googleProvider.setCustomParameters({ prompt: "select_account" });

    const task = (async () => {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        return await syncFirebaseUser(result.user, { freshLogin: true });
      } catch (err) {
        if (err?.code === "auth/popup-blocked") {
          await signInWithRedirect(auth, googleProvider);
          return null;
        }
        const message = readableError(err, "Google sign-in failed.");
        setError(message);
        throw new Error(message);
      }
    })();

    googleInFlightRef.current = task;
    try {
      return await task;
    } finally {
      googleInFlightRef.current = null;
    }
  };

  const switchRole = (role) => {
    setActiveRole(role);
    localStorage.setItem("ql_active_role", role);
  };

  const logout = async () => {
    try {
      if (auth) await firebaseSignOut(auth);
    } finally {
      ["ql_access", "ql_refresh", "ql_user", "ql_active_role"].forEach((key) =>
        localStorage.removeItem(key),
      );
      setUser(null);
      setActiveRole("customer");
    }
  };

  const updateProfile = (partial) => {
    const next = { ...user, ...partial };
    localStorage.setItem("ql_user", JSON.stringify(next));
    setUser(next);
  };

  const value = {
    user,
    activeRole,
    primaryRole: user?.role || "customer",
    switchRole,
    loading,
    error,
    setError,
    isAuthenticated: !!user,
    loginWithEmail,
    registerWithEmail,
    loginWithGoogle,
    logout,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

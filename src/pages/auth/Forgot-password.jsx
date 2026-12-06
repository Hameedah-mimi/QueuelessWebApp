import { useState } from "react";
import { Link } from "react-router-dom";
import { sendPasswordResetEmail } from "firebase/auth";
import {
  Mail,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { motion } from "framer-motion";
import PublicNavbar from "../../components/layout/PublicNavbar";
import { auth } from "../../firebase";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSent(false);
    if (!auth) {
      setError("Firebase is not configured.");
      return;
    }

    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSent(true);
    } catch (err) {
      const msg =
        err?.code === "auth/invalid-email"
          ? "Please enter a valid email address."
          : err?.code === "auth/user-not-found"
            ? "No account was found with this email."
            : err?.message || "Could not send password reset email.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNavbar />
      <main className="min-h-[calc(100vh-64px)] flex items-center justify-center p-4 sm:p-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-md bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-9"
        >
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-teal-700 mb-5"
          >
            <ArrowLeft size={15} />
            Back to sign in
          </Link>

          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Reset your password
          </h1>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">
            Enter your account email and we&apos;ll send you a secure link to
            choose a new password.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 flex items-start gap-2"
            >
              <AlertCircle size={17} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {sent && (
            <div
              role="status"
              className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 flex items-start gap-2"
            >
              <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
              <span>
                Reset link sent! Check your inbox (and Spam folder) for{" "}
                <strong>{email}</strong>.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              Email address
              <div className="relative mt-1.5">
                <Mail
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  className="input pl-10"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3.5 flex items-center justify-center gap-2 font-semibold shadow-sm"
            >
              {loading ? "Sending link…" : "Send reset link"}
              <ArrowRight size={16} />
            </button>
          </form>
        </motion.div>
      </main>
    </div>
  );
}

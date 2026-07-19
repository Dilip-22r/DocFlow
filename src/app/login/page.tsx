"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const USERS = [
  { email: "alice@example.com",  name: "Alice Author",  role: "AUTHOR",   icon: "✍" },
  { email: "bob@example.com",    name: "Bob Reviewer",  role: "REVIEWER", icon: "⌖" },
  { email: "admin@example.com",  name: "Admin User",    role: "ADMIN",    icon: "◈" },
  { email: "viewer@example.com", name: "Viewer User",   role: "VIEWER",   icon: "◎" },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function login() {
    if (!picked || loading) return;
    setLoading(true); setErr(null);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: picked }),
      });
      if (!r.ok) { setErr((await r.json()).error ?? "Login failed"); return; }
      router.push("/dashboard");
    } catch { setErr("Network error"); }
    finally { setLoading(false); }
  }

  return (
    <div className="login-wrap">
      {/* Left — brand */}
      <div className="login-left fade-left">
        <div>
          <div className="logo" style={{ padding: 0, border: "none", marginBottom: 0 }}>
            <div className="logo-mark" style={{ width: 36, height: 36, fontSize: 18 }}>D</div>
            <span className="logo-text">DocFlow</span>
          </div>
          <h1 className="login-headline">
            Document<br />
            control,<br />
            <em>done right.</em>
          </h1>
          <p className="login-desc">
            Role-based document approval with a strict state machine, full audit trail, and zero-trust sessions.
          </p>
          <ul className="feat-list">
            <li>6-state lifecycle with enforced transitions</li>
            <li>Anti-self-review built into every approval</li>
            <li>Optimistic concurrency on every write</li>
            <li>Append-only audit log, always in the same transaction</li>
          </ul>
        </div>
        <p style={{ fontSize: 11, color: "var(--t4)" }}>Demo environment · No real authentication</p>
      </div>

      {/* Right — form */}
      <div className="login-right">
        <div className="login-form-wrap fade-up">
          <h2 className="login-form-title">Sign in</h2>
          <p className="login-form-sub">Pick any seeded account to continue</p>

          <div className="user-cards" style={{ marginBottom: 16 }}>
            {USERS.map((u) => (
              <button
                key={u.email}
                id={`pick-${u.role.toLowerCase()}`}
                className={`user-card${picked === u.email ? " picked" : ""}`}
                onClick={() => setPicked(u.email)}
                type="button"
              >
                <span className={`badge badge r-${u.role}`} style={{ fontSize: "10px" }}>
                  {u.icon} {u.role}
                </span>
                <div className="uc-name">{u.name}</div>
                <div className="uc-email">{u.email}</div>
              </button>
            ))}
          </div>

          {err && (
            <div className="toast t-err" style={{ position: "static", animation: "none", marginBottom: 12 }}>
              ⚠ {err}
            </div>
          )}

          <button
            id="login-btn"
            className="btn btn-lime btn-lg btn-full"
            onClick={login}
            disabled={!picked || loading}
          >
            {loading ? <><span className="spin" /> Signing in…</> : "Sign in →"}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type User = { id:string; name:string; email:string; role:string };

export default function NewDocPage() {
  const router = useRouter();
  const [user,  setUser]  = useState<User|null>(null);
  const [title, setTitle] = useState("");
  const [body,  setBody]  = useState("");
  const [loading,setLoading] = useState(false);
  const [err,   setErr]   = useState<string|null>(null);

  useEffect(()=>{
    fetch("/api/auth/me").then(r=>{
      if (!r.ok){ router.push("/login"); return; }
      r.json().then(u=>{
        if (u.role!=="AUTHOR"){ router.push("/dashboard"); return; }
        setUser(u);
      });
    });
  },[router]);

  async function submit(e:React.FormEvent){
    e.preventDefault();
    if (loading) return;
    setErr(null); setLoading(true);
    try {
      const r = await fetch("/api/documents",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({title,body}),
      });
      const d = await r.json();
      if (!r.ok){ setErr(d.error??"Failed"); return; }
      router.push(`/documents/${d.id}`);
    } catch { setErr("Network error"); }
    finally { setLoading(false); }
  }

  if (!user) return null;

  return (
    <div className="shell">
      <aside className="sidebar fade-left">
        <div className="logo">
          <div className="logo-mark">D</div>
          <span className="logo-text">DocFlow</span>
        </div>
        <Link href="/dashboard" className="nav-link">▤ Documents</Link>
        <Link href="/documents/new" className="nav-link active">＋ New Document</Link>
        <div style={{marginTop:"auto"}}/>
        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="user-name">{user.name}</div>
            <div className="user-email">{user.email}</div>
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="ph fade-up">
          <div>
            <h1 className="ph-title font-display">New Document</h1>
            <p className="ph-sub">Saved as Draft — submit when ready for review</p>
          </div>
          <Link href="/dashboard" className="btn btn-ghost">← Back</Link>
        </div>

        <div style={{maxWidth:640}}>
          <form onSubmit={submit} className="fade-up" style={{animationDelay:".04s"}}>
            <div className="card" style={{padding:24,display:"flex",flexDirection:"column",gap:18}}>
              <div className="field">
                <label className="label" htmlFor="title">Title</label>
                <input
                  id="title" className="input"
                  placeholder="Clear, descriptive title…"
                  value={title} onChange={e=>setTitle(e.target.value)}
                  required maxLength={200}
                />
                <span style={{fontSize:11,color:"var(--t4)",textAlign:"right"}}>
                  {title.length}/200
                </span>
              </div>
              <div className="field">
                <label className="label" htmlFor="body">Body</label>
                <textarea
                  id="body" className="input"
                  placeholder="Document content…"
                  value={body} onChange={e=>setBody(e.target.value)}
                  required rows={10}
                />
              </div>
              {err && (
                <div className="toast t-err" style={{position:"static",animation:"none"}}>
                  ⚠ {err}
                </div>
              )}
              <div className="flex gap-3" style={{justifyContent:"flex-end"}}>
                <Link href="/dashboard" className="btn btn-ghost">Cancel</Link>
                <button
                  id="create-btn" type="submit" className="btn btn-lime"
                  disabled={loading||!title.trim()||!body.trim()}
                >
                  {loading?<><span className="spin"/>Creating…</>:"Create Draft →"}
                </button>
              </div>
            </div>
          </form>

          <div className="card fade-up" style={{padding:16,marginTop:12,animationDelay:".08s"}}>
            <p className="nav-label" style={{marginBottom:10}}>Workflow</p>
            <div style={{display:"flex",flexDirection:"column",gap:6}}>
              {[
                ["DRAFT","Created now"],
                ["SUBMITTED","You submit it for review"],
                ["APPROVED","Reviewer approves"],
                ["PUBLISHED","Reviewer or admin publishes"],
              ].map(([s,d])=>(
                <div key={s} className="flex items-c gap-2" style={{fontSize:12.5}}>
                  <span className={`badge b-${s}`} style={{fontSize:9}}>{s}</span>
                  <span style={{color:"var(--t3)"}}>{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

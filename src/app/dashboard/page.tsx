"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Role = "AUTHOR"|"REVIEWER"|"ADMIN"|"VIEWER";
type DocState = "DRAFT"|"SUBMITTED"|"APPROVED"|"PUBLISHED"|"REJECTED"|"ARCHIVED";
type User = { id:string; name:string; email:string; role:Role };
type Doc  = {
  id:string; title:string; body:string; state:DocState;
  version:number; authorId:string; updatedAt:string;
  author:{ id:string; name:string; email:string };
};

const STATES:DocState[] = ["DRAFT","SUBMITTED","APPROVED","PUBLISHED","REJECTED","ARCHIVED"];
const STATE_ICON:Record<DocState,string> = {
  DRAFT:"📝",SUBMITTED:"📤",APPROVED:"✅",PUBLISHED:"🚀",REJECTED:"❌",ARCHIVED:"📦"
};
const STATE_COLOR:Record<DocState,string> = {
  DRAFT:"var(--s-draft)",SUBMITTED:"var(--s-submitted)",APPROVED:"var(--s-approved)",
  PUBLISHED:"var(--s-published)",REJECTED:"var(--s-rejected)",ARCHIVED:"var(--s-archived)"
};

function Badge({ state }:{ state:DocState }) {
  return (
    <span className={`badge b-${state}`}>
      <span className={`b-dot${state==="SUBMITTED"?" pulse":""}`}/>
      {state}
    </span>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [user,  setUser]  = useState<User|null>(null);
  const [docs,  setDocs]  = useState<Doc[]>([]);
  const [loading,setLoading] = useState(true);
  const [filter, setFilter]  = useState<DocState|"ALL">("ALL");

  useEffect(()=>{
    (async()=>{
      const mr = await fetch("/api/auth/me");
      if (!mr.ok){ router.push("/login"); return; }
      setUser(await mr.json());
      const dr = await fetch("/api/documents");
      if (dr.ok) setDocs(await dr.json());
      setLoading(false);
    })();
  },[router]);

  async function logout(){
    await fetch("/api/auth/logout",{method:"POST"});
    router.push("/login");
  }

  if (!user) return null;

  const counts = STATES.reduce((a,s)=>{ a[s]=docs.filter(d=>d.state===s).length; return a; },{} as Record<DocState,number>);
  const shown  = filter==="ALL" ? docs : docs.filter(d=>d.state===filter);

  return (
    <div className="shell">
      {/* Sidebar */}
      <aside className="sidebar fade-left">
        <div className="logo">
          <div className="logo-mark">D</div>
          <span className="logo-text">DocFlow</span>
        </div>
        <span className="nav-label">Workspace</span>
        <Link href="/dashboard" className="nav-link active">
          <span>▤</span> Documents
        </Link>
        {user.role==="AUTHOR" && (
          <Link href="/documents/new" className="nav-link">
            <span>＋</span> New Document
          </Link>
        )}
        <div style={{marginTop:"auto"}}/>
        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="flex items-c justify-b gap-2">
              <div>
                <div className="user-name">{user.name}</div>
                <div className="user-email">{user.email}</div>
              </div>
              <span className={`badge r-${user.role}`} style={{fontSize:9}}>{user.role}</span>
            </div>
          </div>
          <button id="logout-btn" className="btn btn-ghost btn-full btn-sm" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        {/* Header */}
        <div className="ph fade-up">
          <div>
            <h1 className="ph-title font-display">Documents</h1>
            <p className="ph-sub">
              {user.role==="VIEWER" && "Published documents visible to you"}
              {user.role==="AUTHOR" && "Your documents across all states"}
              {user.role==="REVIEWER" && "Review queue and your history"}
              {user.role==="ADMIN" && "All documents in the system"}
            </p>
          </div>
          {user.role==="AUTHOR" && (
            <Link href="/documents/new" className="btn btn-lime">＋ New Document</Link>
          )}
        </div>

        {/* Stat bar */}
        {docs.length>0 && (
          <div className="stats fade-up" style={{animationDelay:".04s"}}>
            {STATES.filter(s=>counts[s]>0).map(s=>(
              <div
                key={s}
                className={`stat-item${filter===s?" active":""}`}
                onClick={()=>setFilter(filter===s?"ALL":s)}
              >
                <div className="stat-n" style={{color:STATE_COLOR[s]}}>{counts[s]}</div>
                <div className="stat-l">{s}</div>
              </div>
            ))}
          </div>
        )}

        {/* Pills */}
        {docs.length>0 && (
          <div className="pills fade-up" style={{animationDelay:".07s"}}>
            <button className={`pill${filter==="ALL"?" on":""}`} onClick={()=>setFilter("ALL")}>
              All ({docs.length})
            </button>
            {STATES.filter(s=>counts[s]>0).map(s=>(
              <button key={s} className={`pill${filter===s?" on":""}`} onClick={()=>setFilter(filter===s?"ALL":s)}>
                {STATE_ICON[s]} {s} ({counts[s]})
              </button>
            ))}
          </div>
        )}

        {/* Document list */}
        {loading ? (
          <div style={{display:"flex",flexDirection:"column",gap:8}}>
            {[0,1,2].map(i=><div key={i} className="skeleton" style={{height:58}}/>)}
          </div>
        ) : shown.length===0 ? (
          <div className="empty fade-up">
            <div className="empty-icon">📭</div>
            <div className="empty-title">{docs.length===0?"No documents yet":`No ${filter} documents`}</div>
            {user.role==="AUTHOR" && docs.length===0 && (
              <Link href="/documents/new" className="btn btn-lime" style={{marginTop:12}}>Create first document →</Link>
            )}
          </div>
        ) : (
          <div className="doc-list fade-up" style={{animationDelay:".1s"}}>
            <div className="doc-list-header">
              <span>Title</span>
              <span>Status</span>
              <span>Author</span>
              <span>Updated</span>
            </div>
            {shown.map(doc=>(
              <Link href={`/documents/${doc.id}`} key={doc.id} className="doc-row">
                <div>
                  <div className="doc-row-title truncate">{doc.title}</div>
                  <div className="doc-row-sub truncate">{doc.body.slice(0,80)}…</div>
                </div>
                <div><Badge state={doc.state}/></div>
                <div className="doc-row-cell">{doc.author?.name ?? "—"}</div>
                <div className="doc-row-cell flex items-c gap-2">
                  <span className="ver">v{doc.version}</span>
                  {new Date(doc.updatedAt).toLocaleDateString("en-GB",{day:"numeric",month:"short"})}
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

export function DatabaseNotice() {
  return (
    <div className="card">
      The live Neon database is unavailable in this environment. Pages still render so builds can succeed without
      <span className="mono"> DATABASE_URL</span>.
    </div>
  );
}

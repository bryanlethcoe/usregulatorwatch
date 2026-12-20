export function QueryTimeoutNotice() {
  return (
    <div className="card mt-6">
      This lookup took too long on the current database compute. Narrow the filters to an indexed
      field such as state, year, registry ID, or activity number, then try again.
    </div>
  );
}

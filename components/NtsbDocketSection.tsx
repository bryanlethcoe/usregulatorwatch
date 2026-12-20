import { Pagination } from "@/components/Pagination";
import { groupDocketItems, type DocketFeed } from "@/lib/dockets";
import { docketItemHref, ntsbDocketPageUrl, rewriteNtsbDocketUrl } from "@/lib/ntsb";

export function NtsbDocketSection({
  recordId,
  ntsbNumber,
  storedDocketUrl,
  feed,
  category,
  q,
}: {
  recordId: string;
  ntsbNumber: string;
  storedDocketUrl?: string | null;
  feed: DocketFeed;
  category?: string;
  q?: string;
}) {
  const docketPageUrl =
    rewriteNtsbDocketUrl(storedDocketUrl, ntsbNumber) ?? ntsbDocketPageUrl(ntsbNumber);
  const groups = groupDocketItems(feed.items);
  const pathname = `/records/${recordId}`;
  const params = {
    docket_category: category,
    docket_q: q,
  };

  return (
    <section className="mt-10">
      <h2 className="serif text-3xl">
        {feed.available
          ? `Docket (${feed.total.toLocaleString("en-US")} files)`
          : "Docket"}
      </h2>
      <p className="mt-2 text-[var(--ink-soft)]">
        Titles and links only. Personnel files can appear in NTSB dockets; this desk does not
        republish personal contact details.
      </p>
      <p className="mt-3">
        <a className="btn" href={docketPageUrl} rel="noreferrer">
          Open NTSB docket page
        </a>
      </p>

      {!feed.available || feed.total === 0 ? (
        <div className="card mt-4">
          {feed.available
            ? "No docket files are stored for this investigation yet."
            : "The docket file list is not loaded yet. Use the NTSB docket page for the official file list."}
        </div>
      ) : (
        <>
          <form className="card mt-4 grid gap-3 md:grid-cols-3" method="get">
            <label className="text-sm">
              Filter titles
              <input
                className="mt-1"
                type="search"
                name="docket_q"
                defaultValue={q ?? ""}
                placeholder="Search docket titles"
              />
            </label>
            <label className="text-sm">
              Category
              <select className="mt-1" name="docket_category" defaultValue={category ?? ""}>
                <option value="">All categories</option>
                {feed.categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button className="btn btn-primary" type="submit">
                Filter docket
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-4">
            {groups.map((group) => (
              <div key={group.category} className="card">
                <h3 className="serif text-xl">{group.category}</h3>
                <ul className="mt-3 space-y-2">
                  {group.items.map((item) => (
                    <li key={`${item.ntsb_number}-${item.sequence ?? item.title}`}>
                      <a className="underline" href={docketItemHref(item)} rel="noreferrer">
                        {item.title}
                      </a>
                      {item.is_ntsb_report ? (
                        <span className="ml-2 text-sm text-[var(--ink-soft)]">NTSB report</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <DocketPagination
            pathname={pathname}
            params={params}
            page={feed.page}
            total={feed.total}
          />
        </>
      )}
    </section>
  );
}

function DocketPagination({
  pathname,
  params,
  page,
  total,
}: {
  pathname: string;
  params: Record<string, string | undefined>;
  page: number;
  total: number;
}) {
  return (
    <Pagination
      pathname={pathname}
      params={{
        ...params,
        docket_page: undefined,
      }}
      page={page}
      total={total}
      pageParam="docket_page"
    />
  );
}

import { useMemo, useState } from "react";
import type { Customer } from "../types";

type Props = {
  customers: Customer[];
  selectedCustomerId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
};

export default function CustomerTable({
  customers,
  selectedCustomerId,
  onSelect,
  onAdd,
}: Props) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<
    "name-asc" | "name-desc" | "newest" | "oldest"
  >("name-asc");
  const [page, setPage] = useState(1);
  const pageSize = 6;

  const visible = useMemo(() => {
    const term = search.toLowerCase();
    return customers
      .filter((customer) =>
        `${customer.name} ${customer.email} ${customer.phone}`
          .toLowerCase()
          .includes(term),
      )
      .sort((a, b) => {
        if (sort === "name-asc") return a.name.localeCompare(b.name);
        if (sort === "name-desc") return b.name.localeCompare(a.name);
        if (sort === "oldest") return a.createdAt.localeCompare(b.createdAt);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [customers, search, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, pages);
  const paged = visible.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Customer management</p>
          <h1>Customers</h1>
        </div>
        <button className="primary-button" onClick={onAdd}>
          <span>+</span> Add customer
        </button>
      </div>
      <div className="toolbar">
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search customers..."
          />
        </label>
        <label className="sort-control">
          Sort
          <select
            value={sort}
            onChange={(event) =>
              setSort(
                event.target.value as
                  | "name-asc"
                  | "name-desc"
                  | "newest"
                  | "oldest",
              )
            }
          >
            <option value="name-asc">Name A-Z</option>
            <option value="name-desc">Name Z-A</option>
            <option value="newest">New to Old</option>
            <option value="oldest">Old to New</option>
          </select>
        </label>
      </div>
      <div className="table-card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Contact</th>
              <th>Location</th>
              <th>Created</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {paged.map((customer) => (
              <tr
                key={customer.id}
                className={
                  selectedCustomerId === customer.id ? "selected-row" : ""
                }
              >
                <td>
                  <button
                    className="customer-name"
                    onClick={() => onSelect(customer.id)}
                  >
                    <span className="initial-avatar">
                      {customer.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <strong>{customer.name}</strong>
                      <small>ID: {customer.id.slice(-8).toUpperCase()}</small>
                    </span>
                  </button>
                </td>
                <td>
                  <span className="main-text">{customer.email || "—"}</span>
                  <small>{customer.phone || "—"}</small>
                </td>
                <td>
                  <span className="main-text">
                    {customer.billingAddress.city || "—"}
                  </span>
                  <small>{customer.billingAddress.country || "—"}</small>
                </td>
                <td>{new Date(customer.createdAt).toLocaleDateString()}</td>
                <td>
                  <button
                    className="row-action"
                    onClick={() => onSelect(customer.id)}
                  >
                    ›
                  </button>
                </td>
              </tr>
            ))}
            {paged.length === 0 && (
              <tr>
                <td colSpan={5}>
                  <div className="empty-state">
                    No customers found. Add your first customer to get started.
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="pagination">
          <span>
            Showing {paged.length} of {visible.length} customers
          </span>
          <div>
            <button
              disabled={safePage === 1}
              onClick={() => setPage(safePage - 1)}
            >
              ‹
            </button>
            <button className="page-active">{safePage}</button>
            <button
              disabled={safePage === pages}
              onClick={() => setPage(safePage + 1)}
            >
              ›
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

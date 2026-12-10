import { NavLink } from "react-router-dom";
import type { ReactNode } from "react";

type Props = { children: ReactNode };

export default function AppLayout({ children }: Props) {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">Q</span>
          <span>Quantic Billing</span>
        </div>
        <div className="topbar-actions">
          <span className="user-avatar">DK</span>
          <div>
            <strong>Dinesh Kumar</strong>
            <small>Administrator</small>
          </div>
        </div>
      </header>
      <nav className="nav-tabs">
        <NavLink
          to="/customers"
          className={({ isActive }) => `nav-tab ${isActive ? "active" : ""}`}
        >
          Customers
        </NavLink>
        <NavLink
          to="/billing"
          className={({ isActive }) => `nav-tab ${isActive ? "active" : ""}`}
        >
          Billing
        </NavLink>
      </nav>
      <section className="content">{children}</section>
    </main>
  );
}

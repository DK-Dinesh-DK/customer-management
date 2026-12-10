import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import AppLayout from "./components/AppLayout";
import {
  loadCustomers,
  loadInvoices,
  saveCustomers,
  saveInvoices,
} from "./storage";
import type { Customer, Invoice } from "./types";
import "./App.css";

const CustomerTable = lazy(() => import("./components/CustomerTable"));
const CustomerModal = lazy(() => import("./components/CustomerModal"));
const BillingWorkspace = lazy(() => import("./components/BillingWorkspace"));

function App() {
  const location = useLocation();
  const isBillingRoute = location.pathname === "/billing";
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [showCustomerModal, setShowCustomerModal] = useState(false);

  useEffect(() => {
    void Promise.all([loadCustomers(), loadInvoices()]).then(
      ([storedCustomers, storedInvoices]) => {
        setCustomers(storedCustomers ?? []);
        setInvoices(storedInvoices ?? []);
      },
    );
  }, []);

  const createCustomer = async (customer: Customer) => {
    const next = [customer, ...customers];
    await saveCustomers(next);
    setCustomers(next);
    setSelectedCustomerId(customer.id);
    setShowCustomerModal(false);
  };

  const createInvoice = async (invoice: Invoice) => {
    const next = [invoice, ...invoices];
    await saveInvoices(next);
    setInvoices(next);
  };

  const toggleInvoiceStatus = async (invoice: Invoice) => {
    const next = invoices.map((item) =>
      item.id === invoice.id
        ? {
            ...item,
            status:
              item.status === "paid" ? ("unpaid" as const) : ("paid" as const),
          }
        : item,
    );
    await saveInvoices(next);
    setInvoices(next);
  };

  return (
    <AppLayout>
      <Suspense
        fallback={
          <div className="loading-state" role="status">
            Loading workspace…
          </div>
        }
      >
        {isBillingRoute ? (
          <BillingWorkspace
            customers={customers}
            invoices={invoices}
            selectedCustomerId={selectedCustomerId}
            onSelectCustomer={setSelectedCustomerId}
            onCreate={createInvoice}
            onToggleStatus={toggleInvoiceStatus}
          />
        ) : (
          <CustomerTable
            customers={customers}
            selectedCustomerId={selectedCustomerId}
            onSelect={setSelectedCustomerId}
            onAdd={() => setShowCustomerModal(true)}
          />
        )}
      </Suspense>
      {showCustomerModal && (
        <Suspense fallback={null}>
          <CustomerModal
            customers={customers}
            onClose={() => setShowCustomerModal(false)}
            onCreate={createCustomer}
          />
        </Suspense>
      )}
    </AppLayout>
  );
}

export default App;

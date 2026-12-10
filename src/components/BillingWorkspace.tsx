import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import type { Customer, Invoice } from "../types";
import { formatMoney, generateInvoiceNumber, makeId } from "../utils";

const invoiceSchema = z
  .object({
    date: z.string().min(1, "Invoice date is required"),
    dueDate: z.string().min(1, "Due date is required"),
    items: z
      .array(
        z.object({
          description: z.string().trim().min(2, "Description is required"),
          quantity: z.number().positive("Quantity must be positive"),
          price: z.number().nonnegative("Price cannot be negative"),
        }),
      )
      .min(1, "Add at least one item"),
  })
  .superRefine((value, ctx) => {
    const today = new Date().toISOString().slice(0, 10);
    if (value.date < today)
      ctx.addIssue({
        code: "custom",
        path: ["date"],
        message: "Invoice date cannot be in the past",
      });
    if (value.dueDate < today)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Due date cannot be in the past",
      });
    else if (value.dueDate < value.date)
      ctx.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Due date must be on or after the invoice date",
      });
  });

type InvoiceForm = z.infer<typeof invoiceSchema>;
type Props = {
  customers: Customer[];
  invoices: Invoice[];
  selectedCustomerId: string;
  onSelectCustomer: (id: string) => void;
  onCreate: (invoice: Invoice) => Promise<void>;
  onToggleStatus: (invoice: Invoice) => Promise<void>;
};

export default function BillingWorkspace({
  customers,
  invoices,
  selectedCustomerId,
  onSelectCustomer,
  onCreate,
  onToggleStatus,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "unpaid">(
    "all",
  );
  const [confirmingInvoiceId, setConfirmingInvoiceId] = useState<string | null>(
    null,
  );
  const today = new Date().toISOString().slice(0, 10);
  const form = useForm<InvoiceForm>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      date: today,
      dueDate: today,
      items: [{ description: "", quantity: 1, price: 0 }],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });
  const values = form.watch();
  const total = (values.items ?? []).reduce(
    (sum, item) =>
      sum + (Number(item.quantity) || 0) * (Number(item.price) || 0),
    0,
  );

  const submit = form.handleSubmit(async (values) => {
    if (!selectedCustomerId) return;
    await onCreate({
      id: generateInvoiceNumber(invoices),
      customerId: selectedCustomerId,
      date: values.date,
      dueDate: values.dueDate,
      items: values.items.map((item) => ({ ...item, id: makeId("item") })),
      status: "unpaid",
      total: values.items.reduce(
        (sum, item) => sum + item.quantity * item.price,
        0,
      ),
      createdAt: new Date().toISOString(),
    });
    form.reset({
      date: today,
      dueDate: today,
      items: [{ description: "", quantity: 1, price: 0 }],
    });
  });

  const filtered = invoices
    .filter((invoice) => invoice.customerId === selectedCustomerId)
    .filter(
      (invoice) => statusFilter === "all" || invoice.status === statusFilter,
    );

  return (
    <section className="billing-section" id="billing">
      <div className="section-heading compact">
        <div>
          <p className="eyebrow">Billing workspace</p>
          <h2>Invoice management</h2>
        </div>
      </div>
      <label className="customer-select">
        Selected customer
        <select
          value={selectedCustomerId}
          onChange={(event) => onSelectCustomer(event.target.value)}
        >
          <option value="">Choose a customer</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name}
            </option>
          ))}
        </select>
      </label>
      {selectedCustomerId ? (
        <div className="billing-grid">
          <form className="invoice-form card" onSubmit={submit}>
            <h3>Create new invoice</h3>
            <div className="date-grid">
              <label>
                Invoice date
                <input type="date" min={today} {...form.register("date")} />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  min={form.watch("date") || today}
                  {...form.register("dueDate")}
                />
              </label>
            </div>
            {(form.formState.errors.date || form.formState.errors.dueDate) && (
              <p className="form-error">
                {form.formState.errors.date?.message ||
                  form.formState.errors.dueDate?.message}
              </p>
            )}
            <div className="items-header">
              <span>Item description</span>
              <span>Qty</span>
              <span>Price</span>
              <span></span>
            </div>
            {fields.map((field, index) => (
              <div className="item-row" key={field.id}>
                <div>
                  <input
                    placeholder="Item or service"
                    {...form.register(`items.${index}.description`)}
                  />
                  {form.formState.errors.items?.[index]?.description && (
                    <small className="form-error">
                      {form.formState.errors.items[index]?.description?.message}
                    </small>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  step="1"
                  {...form.register(`items.${index}.quantity`, {
                    valueAsNumber: true,
                  })}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  {...form.register(`items.${index}.price`, {
                    valueAsNumber: true,
                  })}
                />
                <button
                  type="button"
                  className="remove-item"
                  onClick={() => fields.length > 1 && remove(index)}
                  aria-label="Remove item"
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className="add-item"
              onClick={() => append({ description: "", quantity: 1, price: 0 })}
            >
              + Add item
            </button>
            <div className="invoice-summary">
              <span>Subtotal</span>
              <strong>{formatMoney(total)}</strong>
            </div>
            <button className="primary-button create-invoice" type="submit">
              Create invoice
            </button>
          </form>
          <div className="invoice-list card">
            <div className="invoice-list-heading">
              <h3>Recent invoices</h3>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as "all" | "paid" | "unpaid",
                  )
                }
              >
                <option value="all">All status</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </div>
            <div className="invoice-table">
              <div className="invoice-table-head">
                <span>Invoice</span>
                <span>Due date</span>
                <span>Amount</span>
                <span>Status</span>
              </div>
              {filtered?.map((invoice) => (
                <div className="invoice-row" key={invoice.id}>
                  <span>
                    <strong>#{invoice.id}</strong>
                    <small>{new Date(invoice.date).toLocaleDateString()}</small>
                  </span>
                  <span>{new Date(invoice.dueDate).toLocaleDateString()}</span>
                  <strong>{formatMoney(invoice.total)}</strong>
                  <span className="status-cell">
                    <button
                      type="button"
                      className={`status ${invoice.status}`}
                      title={`Change from ${invoice.status} to ${invoice.status === "paid" ? "unpaid" : "paid"}`}
                      aria-expanded={confirmingInvoiceId === invoice.id}
                      onClick={() =>
                        setConfirmingInvoiceId(
                          confirmingInvoiceId === invoice.id
                            ? null
                            : invoice.id,
                        )
                      }
                    >
                      {invoice.status}
                    </button>
                    {confirmingInvoiceId === invoice.id && (
                      <span
                        className="status-confirm-popover"
                        role="dialog"
                        aria-label="Confirm invoice status change"
                      >
                        <strong>
                          Change to{" "}
                          {invoice.status === "paid" ? "unpaid" : "paid"}?
                        </strong>
                        <span>
                          Are you sure you want to update this invoice?
                        </span>
                        <span className="status-confirm-actions">
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setConfirmingInvoiceId(null)}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="primary-button"
                            onClick={() => {
                              void onToggleStatus(invoice).then(() =>
                                setConfirmingInvoiceId(null),
                              );
                            }}
                          >
                            Confirm
                          </button>
                        </span>
                      </span>
                    )}
                  </span>
                </div>
              ))}
              {filtered.length === 0 && (
                <div className="empty-state">
                  No invoices for this customer.
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="billing-empty card">
          Select or add a customer to start creating invoices.
        </div>
      )}
    </section>
  );
}

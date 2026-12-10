import localforage from "localforage";
import type { Customer, Invoice } from "./types";

const customersStore = localforage.createInstance({
  name: "quantic-billing",
  storeName: "customers",
});
const invoicesStore = localforage.createInstance({
  name: "quantic-billing",
  storeName: "invoices",
});

export const loadCustomers = () => customersStore.getItem<Customer[]>("items");
export const saveCustomers = (customers: Customer[]) =>
  customersStore.setItem("items", customers);
export const loadInvoices = () => invoicesStore.getItem<Invoice[]>("items");
export const saveInvoices = (invoices: Invoice[]) =>
  invoicesStore.setItem("items", invoices);

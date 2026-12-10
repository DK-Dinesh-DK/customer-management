import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import CustomerTable from './components/CustomerTable'
import CustomerModal from './components/CustomerModal'
import BillingWorkspace from './components/BillingWorkspace'
import { loadCustomers, loadInvoices, saveCustomers, saveInvoices } from './storage'
import type { Customer, Invoice } from './types'
import './App.css'

function App() {
  const location = useLocation()
  const isBillingRoute = location.pathname === '/billing'
  const [customers, setCustomers] = useState<Customer[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [showCustomerModal, setShowCustomerModal] = useState(false)

  useEffect(() => {
    void Promise.all([loadCustomers(), loadInvoices()]).then(([storedCustomers, storedInvoices]) => {
      setCustomers(storedCustomers ?? [])
      setInvoices(storedInvoices ?? [])
    })
  }, [])

  const createCustomer = async (customer: Customer) => {
    const next = [customer, ...customers]
    await saveCustomers(next)
    setCustomers(next)
    setSelectedCustomerId(customer.id)
    setShowCustomerModal(false)
  }

  const createInvoice = async (invoice: Invoice) => {
    const next = [invoice, ...invoices]
    await saveInvoices(next)
    setInvoices(next)
  }

  const toggleInvoiceStatus = async (invoice: Invoice) => {
    const next = invoices.map((item) => item.id === invoice.id
      ? { ...item, status: item.status === 'paid' ? 'unpaid' as const : 'paid' as const }
      : item)
    await saveInvoices(next)
    setInvoices(next)
  }

  return (
    <AppLayout>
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
      {showCustomerModal && <CustomerModal customers={customers} onClose={() => setShowCustomerModal(false)} onCreate={createCustomer} />}
    </AppLayout>
  )
}

export default App

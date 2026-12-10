import { useEffect, useMemo, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import localforage from 'localforage'
import { z } from 'zod'
import './App.css'

type Address = {
  street: string
  city: string
  state: string
  postalCode: string
  country: string
}

type Customer = {
  id: string
  name: string
  email: string
  phone: string
  billingAddress: Address
  shippingAddress: Address
  createdAt: string
}

type InvoiceItem = {
  id: string
  description: string
  quantity: number
  price: number
}

type Invoice = {
  id: string
  customerId: string
  date: string
  dueDate: string
  items: InvoiceItem[]
  status: 'paid' | 'unpaid'
  total: number
  createdAt: string
}

const addressSchema = z.object({
  street: z.string().trim().min(3, 'Street address is required'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  postalCode: z.string().trim().min(3, 'Postal code is required'),
  country: z.string().trim().min(2, 'Country is required'),
})

const customerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim(),
  phone: z.string().trim(),
  billingAddress: addressSchema,
  shippingAddress: addressSchema,
  sameAsBilling: z.boolean(),
}).superRefine((value, ctx) => {
  if (!value.email && !value.phone) {
    ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter an email or phone number' })
  }
  if (value.email && !z.email().safeParse(value.email).success) {
    ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email address' })
  }
  if (value.phone && !/^(\+?\d[\d\s-]{7,14})$/.test(value.phone)) {
    ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter a valid phone number' })
  }
})

type CustomerForm = z.infer<typeof customerSchema>

const emptyAddress: Address = { street: '', city: '', state: '', postalCode: '', country: '' }

const invoiceSchema = z.object({
  date: z.string().min(1, 'Invoice date is required'),
  dueDate: z.string().min(1, 'Due date is required'),
  items: z.array(z.object({
    description: z.string().trim().min(2, 'Description is required'),
    quantity: z.number().positive('Quantity must be positive'),
    price: z.number().nonnegative('Price cannot be negative'),
  })).min(1, 'Add at least one item'),
}).refine((value) => value.dueDate >= value.date, {
  path: ['dueDate'],
  message: 'Due date must be on or after the invoice date',
})

type InvoiceForm = z.infer<typeof invoiceSchema>

const customersStore = localforage.createInstance({ name: 'quantic-billing', storeName: 'customers' })
const invoicesStore = localforage.createInstance({ name: 'quantic-billing', storeName: 'invoices' })

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatMoney(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
}

function App() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [activeStep, setActiveStep] = useState(1)
  const [showCustomerModal, setShowCustomerModal] = useState(false)
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerSort, setCustomerSort] = useState<'name' | 'newest'>('name')
  const [page, setPage] = useState(1)
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all')

  const customerForm = useForm<CustomerForm>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      billingAddress: emptyAddress,
      shippingAddress: emptyAddress,
      sameAsBilling: false,
    },
  })

  const sameAsBilling = customerForm.watch('sameAsBilling')
  const billingAddress = customerForm.watch('billingAddress')

  useEffect(() => {
    if (sameAsBilling) customerForm.setValue('shippingAddress', billingAddress)
  }, [sameAsBilling, billingAddress, customerForm])

  useEffect(() => {
    void Promise.all([customersStore.getItem<Customer[]>('items'), invoicesStore.getItem<Invoice[]>('items')])
      .then(([storedCustomers, storedInvoices]) => {
        setCustomers(storedCustomers ?? [])
        setInvoices(storedInvoices ?? [])
      })
  }, [])

  const visibleCustomers = useMemo(() => {
    const search = customerSearch.toLowerCase()
    const filtered = customers.filter((customer) =>
      `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(search),
    )
    return [...filtered].sort((a, b) => customerSort === 'name'
      ? a.name.localeCompare(b.name)
      : b.createdAt.localeCompare(a.createdAt))
  }, [customers, customerSearch, customerSort])

  const customerPageSize = 6
  const customerPages = Math.max(1, Math.ceil(visibleCustomers.length / customerPageSize))
  const pagedCustomers = visibleCustomers.slice((page - 1) * customerPageSize, page * customerPageSize)

  useEffect(() => {
    if (page > customerPages) setPage(customerPages)
  }, [customerPages, page])

  const saveCustomers = async (nextCustomers: Customer[]) => {
    await customersStore.setItem('items', nextCustomers)
    setCustomers(nextCustomers)
  }

  const saveInvoices = async (nextInvoices: Invoice[]) => {
    await invoicesStore.setItem('items', nextInvoices)
    setInvoices(nextInvoices)
  }

  const validateStep = async () => {
    if (activeStep === 1) {
      const valid = await customerForm.trigger(['name', 'email', 'phone'])
      if (!valid) return
      const email = customerForm.getValues('email').trim().toLowerCase()
      if (email) {
        const exists = customers.some((customer) => customer.email.toLowerCase() === email)
        if (exists) {
          customerForm.setError('email', { type: 'validate', message: 'A customer with this email already exists' })
          return
        }
      }
      setActiveStep(2)
    } else if (activeStep === 2) {
      const valid = await customerForm.trigger(['billingAddress', 'shippingAddress'])
      if (valid) setActiveStep(3)
    }
  }

  const submitCustomer = customerForm.handleSubmit(async (values) => {
    const customer: Customer = {
      id: makeId('customer'),
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim(),
      billingAddress: values.billingAddress,
      shippingAddress: values.sameAsBilling ? values.billingAddress : values.shippingAddress,
      createdAt: new Date().toISOString(),
    }
    await saveCustomers([customer, ...customers])
    setSelectedCustomerId(customer.id)
    setShowCustomerModal(false)
    setActiveStep(1)
    customerForm.reset()
  })

  const openCustomerModal = () => {
    customerForm.reset()
    setActiveStep(1)
    setShowCustomerModal(true)
  }

  const today = new Date().toISOString().slice(0, 10)
  const invoiceForm = useForm<InvoiceForm>({
    resolver: zodResolver(invoiceSchema),
    defaultValues: {
      date: today,
      dueDate: today,
      items: [{ description: '', quantity: 1, price: 0 }],
    },
  })

  const { fields, append, remove } = useFieldArray({ control: invoiceForm.control, name: 'items' })
  const invoiceValues = invoiceForm.watch()
  const invoiceTotal = (invoiceValues.items ?? []).reduce((sum, item) =>
    sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0)

  const submitInvoice = invoiceForm.handleSubmit(async (values) => {
    if (!selectedCustomerId) return
    const invoice: Invoice = {
      id: makeId('invoice'),
      customerId: selectedCustomerId,
      date: values.date,
      dueDate: values.dueDate,
      items: values.items.map((item) => ({ ...item, id: makeId('item') })),
      status: 'unpaid',
      total: values.items.reduce((sum, item) => sum + item.quantity * item.price, 0),
      createdAt: new Date().toISOString(),
    }
    await saveInvoices([invoice, ...invoices])
    invoiceForm.reset({
      date: today,
      dueDate: today,
      items: [{ description: '', quantity: 1, price: 0 }],
    })
  })

  const toggleInvoiceStatus = async (invoice: Invoice) => {
    const next = invoices.map((item) => item.id === invoice.id
      ? { ...item, status: item.status === 'paid' ? 'unpaid' as const : 'paid' as const }
      : item)
    await saveInvoices(next)
  }

  const customerInvoices = invoices
    .filter((invoice) => invoice.customerId === selectedCustomerId)
    .filter((invoice) => invoiceStatusFilter === 'all' || invoice.status === invoiceStatusFilter)

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark">Q</span><span>Quantic Billing</span></div>
        <div className="topbar-actions">
          <span className="user-avatar">DK</span>
          <div><strong>Dinesh Kumar</strong><small>Administrator</small></div>
        </div>
      </header>

      <nav className="nav-tabs">
        <button className="nav-tab active">Customers</button>
        <button className="nav-tab" onClick={() => document.getElementById('billing')?.scrollIntoView({ behavior: 'smooth' })}>Billing</button>
      </nav>

      <section className="content">
        <div className="section-heading">
          <div><p className="eyebrow">Customer management</p><h1>Customers</h1></div>
          <button className="primary-button" onClick={openCustomerModal}><span>+</span> Add customer</button>
        </div>

        <div className="toolbar">
          <label className="search-box">
            <span aria-hidden="true">⌕</span>
            <input value={customerSearch} onChange={(event) => { setCustomerSearch(event.target.value); setPage(1) }} placeholder="Search customers..." />
          </label>
          <label className="sort-control">Sort
            <select value={customerSort} onChange={(event) => setCustomerSort(event.target.value as 'name' | 'newest')}>
              <option value="name">Name A–Z</option>
              <option value="newest">Newest first</option>
            </select>
          </label>
        </div>

        <div className="table-card">
          <table>
            <thead><tr><th>Customer</th><th>Contact</th><th>Location</th><th>Created</th><th></th></tr></thead>
            <tbody>
              {pagedCustomers.map((customer) => (
                <tr key={customer.id} className={selectedCustomerId === customer.id ? 'selected-row' : ''}>
                  <td><button className="customer-name" onClick={() => setSelectedCustomerId(customer.id)}>
                    <span className="initial-avatar">{customer.name.slice(0, 1).toUpperCase()}</span>
                    <span><strong>{customer.name}</strong><small>ID: {customer.id.slice(-8).toUpperCase()}</small></span>
                  </button></td>
                  <td><span className="main-text">{customer.email || '—'}</span><small>{customer.phone || '—'}</small></td>
                  <td><span className="main-text">{customer.billingAddress.city || '—'}</span><small>{customer.billingAddress.country || '—'}</small></td>
                  <td>{new Date(customer.createdAt).toLocaleDateString()}</td>
                  <td><button className="row-action" onClick={() => setSelectedCustomerId(customer.id)}>›</button></td>
                </tr>
              ))}
              {pagedCustomers.length === 0 && <tr><td colSpan={5}><div className="empty-state">No customers found. Add your first customer to get started.</div></td></tr>}
            </tbody>
          </table>
          <div className="pagination">
            <span>Showing {pagedCustomers.length} of {visibleCustomers.length} customers</span>
            <div>
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>‹</button>
              <button className="page-active">{page}</button>
              <button disabled={page === customerPages} onClick={() => setPage(page + 1)}>›</button>
            </div>
          </div>
        </div>

        <section className="billing-section" id="billing">
          <div className="section-heading compact">
            <div><p className="eyebrow">Billing workspace</p><h2>Invoice management</h2></div>
          </div>
          <label className="customer-select">Selected customer
            <select value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)}>
              <option value="">Choose a customer</option>
              {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select>
          </label>

          {selectedCustomerId ? (
            <div className="billing-grid">
              <form className="invoice-form card" onSubmit={submitInvoice}>
                <h3>Create new invoice</h3>
                <div className="date-grid">
                  <label>Invoice date<input type="date" {...invoiceForm.register('date')} /></label>
                  <label>Due date<input type="date" {...invoiceForm.register('dueDate')} /></label>
                </div>
                {(invoiceForm.formState.errors.date || invoiceForm.formState.errors.dueDate) &&
                  <p className="form-error">{invoiceForm.formState.errors.date?.message || invoiceForm.formState.errors.dueDate?.message}</p>}

                <div className="items-header"><span>Item description</span><span>Qty</span><span>Price</span><span></span></div>
                {fields.map((field, index) => (
                  <div className="item-row" key={field.id}>
                    <div><input placeholder="Item or service" {...invoiceForm.register(`items.${index}.description`)} />
                      {invoiceForm.formState.errors.items?.[index]?.description && <small className="form-error">{invoiceForm.formState.errors.items[index]?.description?.message}</small>}
                    </div>
                    <input type="number" min="1" step="1" {...invoiceForm.register(`items.${index}.quantity`, { valueAsNumber: true })} />
                    <input type="number" min="0" step="0.01" {...invoiceForm.register(`items.${index}.price`, { valueAsNumber: true })} />
                    <button type="button" className="remove-item" onClick={() => fields.length > 1 && remove(index)} aria-label="Remove item">×</button>
                  </div>
                ))}
                <button type="button" className="add-item" onClick={() => append({ description: '', quantity: 1, price: 0 })}>+ Add item</button>
                <div className="invoice-summary"><span>Subtotal</span><strong>{formatMoney(invoiceTotal)}</strong></div>
                <button className="primary-button create-invoice" type="submit">Create invoice</button>
              </form>

              <div className="invoice-list card">
                <div className="invoice-list-heading">
                  <h3>Recent invoices</h3>
                  <select value={invoiceStatusFilter} onChange={(event) => setInvoiceStatusFilter(event.target.value as 'all' | 'paid' | 'unpaid')}>
                    <option value="all">All status</option><option value="paid">Paid</option><option value="unpaid">Unpaid</option>
                  </select>
                </div>
                <div className="invoice-table">
                  <div className="invoice-table-head"><span>Invoice</span><span>Due date</span><span>Amount</span><span>Status</span></div>
                  {customerInvoices.map((invoice) => (
                    <button className="invoice-row" key={invoice.id} onClick={() => void toggleInvoiceStatus(invoice)} title="Click to change status">
                      <span><strong>#{invoice.id.slice(-6).toUpperCase()}</strong><small>{new Date(invoice.date).toLocaleDateString()}</small></span>
                      <span>{new Date(invoice.dueDate).toLocaleDateString()}</span>
                      <strong>{formatMoney(invoice.total)}</strong>
                      <span className={`status ${invoice.status}`}>{invoice.status}</span>
                    </button>
                  ))}
                  {customerInvoices.length === 0 && <div className="empty-state">No invoices for this customer.</div>}
                </div>
              </div>
            </div>
          ) : (
            <div className="billing-empty card">Select or add a customer to start creating invoices.</div>
          )}
        </section>
      </section>

      {showCustomerModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add customer">
          <div className="modal">
            <div className="modal-header"><div><p className="eyebrow">New record</p><h2>Add customer</h2></div>
              <button className="close-button" onClick={() => setShowCustomerModal(false)}>×</button></div>
            <div className="stepper">
              {[1, 2, 3].map((step) => <button key={step} className={activeStep === step ? 'active' : activeStep > step ? 'complete' : ''} onClick={() => step < activeStep && setActiveStep(step)}>
                <span>{activeStep > step ? '✓' : step}</span><small>{step === 1 ? 'Personal' : step === 2 ? 'Address' : 'Review'}</small>
              </button>)}
            </div>
            <form onSubmit={submitCustomer}>
              {activeStep === 1 && <div className="form-step">
                <div className="form-grid">
                  <label>Full name *<input placeholder="e.g. Jane Cooper" {...customerForm.register('name')} />{customerForm.formState.errors.name && <small className="form-error">{customerForm.formState.errors.name.message}</small>}</label>
                  <label>Email address<input placeholder="jane@company.com" {...customerForm.register('email')} />{customerForm.formState.errors.email && <small className="form-error">{customerForm.formState.errors.email.message}</small>}</label>
                  <label>Phone number<input placeholder="+1 555 000 1234" {...customerForm.register('phone')} />{customerForm.formState.errors.phone && <small className="form-error">{customerForm.formState.errors.phone.message}</small>}</label>
                </div>
              </div>}

              {activeStep === 2 && <div className="form-step">
                <div className="address-columns">
                  <fieldset><legend>Billing address</legend>
                    {(['street', 'city', 'state', 'postalCode', 'country'] as const).map((field) => (
                      <label key={field}>{field === 'postalCode' ? 'Postal code' : field[0].toUpperCase() + field.slice(1)}
                        <input {...customerForm.register(`billingAddress.${field}`)} />
                        {customerForm.formState.errors.billingAddress?.[field] && <small className="form-error">{customerForm.formState.errors.billingAddress[field]?.message}</small>}
                      </label>
                    ))}
                  </fieldset>
                  <fieldset disabled={sameAsBilling}><legend>Shipping address</legend>
                    <label className="toggle-row"><input type="checkbox" {...customerForm.register('sameAsBilling')} /><span>Same as billing</span></label>
                    {(['street', 'city', 'state', 'postalCode', 'country'] as const).map((field) => (
                      <label key={field}>{field === 'postalCode' ? 'Postal code' : field[0].toUpperCase() + field.slice(1)}
                        <input {...customerForm.register(`shippingAddress.${field}`)} />
                        {customerForm.formState.errors.shippingAddress?.[field] && <small className="form-error">{customerForm.formState.errors.shippingAddress[field]?.message}</small>}
                      </label>
                    ))}
                  </fieldset>
                </div>
              </div>}

              {activeStep === 3 && <div className="form-step review-step">
                <h3>Review customer details</h3>
                <div className="review-grid">
                  <div><small>Personal</small><strong>{customerForm.watch('name')}</strong><span>{customerForm.watch('email') || customerForm.watch('phone')}</span></div>
                  <div><small>Billing address</small><strong>{customerForm.watch('billingAddress.street')}</strong><span>{customerForm.watch('billingAddress.city')}, {customerForm.watch('billingAddress.state')} {customerForm.watch('billingAddress.postalCode')}</span></div>
                  <div><small>Shipping address</small><strong>{sameAsBilling ? 'Same as billing' : customerForm.watch('shippingAddress.street')}</strong>{!sameAsBilling && <span>{customerForm.watch('shippingAddress.city')}, {customerForm.watch('shippingAddress.country')}</span>}</div>
                </div>
              </div>}

              <div className="modal-footer">
                {activeStep > 1 ? <button type="button" className="secondary-button" onClick={() => setActiveStep(activeStep - 1)}>Back</button> : <button type="button" className="secondary-button" onClick={() => setShowCustomerModal(false)}>Cancel</button>}
                {activeStep < 3 ? <button type="button" className="primary-button" onClick={() => void validateStep()}>Continue</button> : <button type="submit" className="primary-button">Create customer</button>}
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}

export default App

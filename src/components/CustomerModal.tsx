import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { getCountries, getCountryCallingCode } from "react-phone-number-input";
import en from "react-phone-number-input/locale/en.json";
import type { Address, Customer } from "../types";
import { makeId } from "../utils";

const addressSchema = z.object({
  street: z.string().trim().min(3, "Street address is required"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  postalCode: z.string().trim().min(3, "Postal code is required"),
  country: z.string().trim().min(2, "Country is required"),
});

const customerSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    email: z.string().trim(),
    countryCode: z.string().min(1, "Select a country code"),
    phone: z.string().trim(),
    billingAddress: addressSchema,
    shippingAddress: addressSchema,
    sameAsBilling: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.email && !value.phone)
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Enter an email or phone number",
      });
    if (value.email && !z.email().safeParse(value.email).success)
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Enter a valid email address",
      });
    if (value.phone && !/^[\d\s()-]{7,15}$/.test(value.phone))
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Enter a valid phone number",
      });
  });

type CustomerForm = z.infer<typeof customerSchema>;
const emptyAddress: Address = {
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
};

type Props = {
  customers: Customer[];
  onClose: () => void;
  onCreate: (customer: Customer) => Promise<void>;
};

export default function CustomerModal({ customers, onClose, onCreate }: Props) {
  const [activeStep, setActiveStep] = useState(1);
  const [countrySearch, setCountrySearch] = useState("United States");
  const form = useForm<CustomerForm>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: "",
      email: "",
      countryCode: "+1",
      phone: "",
      billingAddress: emptyAddress,
      shippingAddress: emptyAddress,
      sameAsBilling: false,
    },
  });
  const sameAsBilling = form.watch("sameAsBilling");
  const billingAddress = form.watch("billingAddress");

  useEffect(() => {
    if (sameAsBilling) form.setValue("shippingAddress", billingAddress);
  }, [sameAsBilling, billingAddress, form]);

  const validateStep = async () => {
    if (activeStep === 1) {
      if (!(await form.trigger(["name", "email", "countryCode", "phone"])))
        return;
      const email = form.getValues("email").trim().toLowerCase();
      if (
        email &&
        customers.some((customer) => customer.email.toLowerCase() === email)
      ) {
        form.setError("email", {
          type: "validate",
          message: "A customer with this email already exists",
        });
        return;
      }
      setActiveStep(2);
    } else if (activeStep === 2) {
      if (await form.trigger(["billingAddress", "shippingAddress"]))
        setActiveStep(3);
    }
  };

  const submit = form.handleSubmit(async (values) => {
    await onCreate({
      id: makeId("customer"),
      name: values.name.trim(),
      email: values.email.trim(),
      phone: values.phone.trim()
        ? `${values.countryCode} ${values.phone.trim()}`
        : "",
      billingAddress: values.billingAddress,
      shippingAddress: values.sameAsBilling
        ? values.billingAddress
        : values.shippingAddress,
      createdAt: new Date().toISOString(),
    });
  });

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Add customer"
    >
      <div className="modal">
        <div className="modal-header">
          <div>
            <p className="eyebrow">New record</p>
            <h2>Add customer</h2>
          </div>
          <button className="close-button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="stepper">
          {[1, 2, 3].map((step) => (
            <button
              key={step}
              className={
                activeStep === step
                  ? "active"
                  : activeStep > step
                    ? "complete"
                    : ""
              }
              onClick={() => step < activeStep && setActiveStep(step)}
            >
              <span>{activeStep > step ? "✓" : step}</span>
              <small>
                {step === 1 ? "Personal" : step === 2 ? "Address" : "Review"}
              </small>
            </button>
          ))}
        </div>
        <form onSubmit={submit}>
          {activeStep === 1 && (
            <div className="form-step">
              <div className="form-grid">
                <label>
                  Full name *
                  <input
                    placeholder="e.g. Jane Cooper"
                    {...form.register("name")}
                  />
                  {form.formState.errors.name && (
                    <small className="form-error">
                      {form.formState.errors.name.message}
                    </small>
                  )}
                </label>
                <label>
                  Email address
                  <input
                    placeholder="jane@company.com"
                    {...form.register("email")}
                  />
                  {form.formState.errors.email && (
                    <small className="form-error">
                      {form.formState.errors.email.message}
                    </small>
                  )}
                </label>
                <label>
                  Phone number
                  <div className="phone-field">
                    <div className="country-code-field">
                      <input
                        list="country-options"
                        value={countrySearch}
                        onChange={(event) => {
                          const name = event.target.value;
                          setCountrySearch(name);
                          const country = getCountries().find(
                            (code) => en[code] === name,
                          );
                          if (country)
                            form.setValue(
                              "countryCode",
                              `+${getCountryCallingCode(country)}`,
                              { shouldValidate: true },
                            );
                        }}
                        aria-label="Search country"
                        placeholder="Search country"
                      />
                      <datalist id="country-options">
                        {getCountries().map((country) => (
                          <option
                            key={country}
                            value={en[country]}
                          >{`+${getCountryCallingCode(country)} ${en[country]}`}</option>
                        ))}
                      </datalist>
                      <input type="hidden" {...form.register("countryCode")} />
                      <span className="calling-code">
                        {form.watch("countryCode")}
                      </span>
                    </div>
                    <input
                      placeholder="555 000 1234"
                      {...form.register("phone")}
                    />
                  </div>
                  {form.formState.errors.countryCode && (
                    <small className="form-error">
                      {form.formState.errors.countryCode.message}
                    </small>
                  )}
                  {form.formState.errors.phone && (
                    <small className="form-error">
                      {form.formState.errors.phone.message}
                    </small>
                  )}
                </label>
              </div>
            </div>
          )}
          {activeStep === 2 && (
            <div className="form-step">
              <div className="address-columns">
                <fieldset>
                  <legend>Billing address</legend>
                  {(
                    [
                      "street",
                      "city",
                      "state",
                      "postalCode",
                      "country",
                    ] as const
                  ).map((field) => (
                    <label key={field}>
                      {field === "postalCode"
                        ? "Postal code"
                        : field[0].toUpperCase() + field.slice(1)}
                      <input {...form.register(`billingAddress.${field}`)} />
                      {form.formState.errors.billingAddress?.[field] && (
                        <small className="form-error">
                          {form.formState.errors.billingAddress[field]?.message}
                        </small>
                      )}
                    </label>
                  ))}
                </fieldset>
                <fieldset disabled={sameAsBilling}>
                  <legend>Shipping address</legend>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      {...form.register("sameAsBilling")}
                    />
                    <span>Same as billing</span>
                  </label>
                  {(
                    [
                      "street",
                      "city",
                      "state",
                      "postalCode",
                      "country",
                    ] as const
                  ).map((field) => (
                    <label key={field}>
                      {field === "postalCode"
                        ? "Postal code"
                        : field[0].toUpperCase() + field.slice(1)}
                      <input {...form.register(`shippingAddress.${field}`)} />
                      {form.formState.errors.shippingAddress?.[field] && (
                        <small className="form-error">
                          {
                            form.formState.errors.shippingAddress[field]
                              ?.message
                          }
                        </small>
                      )}
                    </label>
                  ))}
                </fieldset>
              </div>
            </div>
          )}
          {activeStep === 3 && (
            <div className="form-step review-step">
              <h3>Review customer details</h3>
              <div className="review-grid">
                <div>
                  <small>Personal</small>
                  <strong>{form.watch("name")}</strong>
                  <span>
                    {form.watch("email") ||
                      `${form.watch("countryCode")} ${form.watch("phone")}`}
                  </span>
                </div>
                <div>
                  <small>Billing address</small>
                  <strong>{form.watch("billingAddress.street")}</strong>
                  <span>
                    {form.watch("billingAddress.city")},{" "}
                    {form.watch("billingAddress.state")}{" "}
                    {form.watch("billingAddress.postalCode")}
                  </span>
                </div>
                <div>
                  <small>Shipping address</small>
                  <strong>
                    {sameAsBilling
                      ? "Same as billing"
                      : form.watch("shippingAddress.street")}
                  </strong>
                  {!sameAsBilling && (
                    <span>
                      {form.watch("shippingAddress.city")},{" "}
                      {form.watch("shippingAddress.country")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
          <div className="modal-footer">
            {activeStep > 1 ? (
              <button
                type="button"
                className="secondary-button"
                onClick={() => setActiveStep(activeStep - 1)}
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
              >
                Cancel
              </button>
            )}
            {activeStep < 3 ? (
              <button
                type="button"
                className="primary-button"
                onClick={() => void validateStep()}
              >
                Continue
              </button>
            ) : (
              <button type="submit" className="primary-button">
                Create customer
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

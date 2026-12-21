import { Input, MobileInput } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { SimpleSelect } from "@/components/ui/select";
import { DateInput } from "@/components/ui/date-input";
import { Heading } from "@/components/ui/typography";
import { formatDate, parseDMY, toISODate } from "@/lib/dates";
import {
  GUARDIAN_RELATIONS, GUARDIAN_LABELS, NOMINEE_RELATIONS, aadhaarDigits, formatAadhaar, cleanRto, checkDetails,
} from "@/domain/customer-details";

// Form values for the details. Dates are kept as typed text (DD/MM/YYYY).

/** Start values from what is already known: the customer (camelCase row), the sale, and the RTO code used last. */
export const detailsFrom = (customer, sale, lastRto = "") => ({
  address: customer?.address ?? "",
  pincode: customer?.pincode ?? "",
  guardianRelation: customer?.guardianRelation ?? "",
  guardianName: customer?.guardianName ?? "",
  dob: formatDate(customer?.dob),
  aadhaar: customer?.aadhaar ?? "",
  pan: customer?.pan ?? "",
  altMobile: customer?.altMobile ?? "",
  nomineeName: sale?.nomineeName ?? "",
  nomineeRelation: sale?.nomineeRelation ?? "",
  nomineeDob: formatDate(sale?.nomineeDob),
  rtoCode: sale?.rtoCode ?? lastRto ?? "",
});

/** The order fields are checked in, so the first one with an error gets the focus. */
export const DETAIL_FIELDS = [
  "address", "pincode", "dob", "guardianRelation", "guardianName", "aadhaar", "pan", "altMobile",
  "nomineeName", "nomineeRelation", "nomineeDob", "rtoCode",
];

/** Check the form. Returns { field: message }. Options as checkDetails: { mobile, required, nominee }. */
export function validateDetails(values, options) {
  const dob = parseDMY(values.dob);
  const nomineeDob = parseDMY(values.nomineeDob);
  const found = checkDetails({ ...values, dob, nomineeDob }, options);
  if (values.dob && !dob) found.dob = "Enter the date as DD/MM/YYYY.";
  if (values.nomineeDob && !nomineeDob) found.nomineeDob = "Enter the date as DD/MM/YYYY.";
  // In form order, so the first key is the first field with a problem.
  return Object.fromEntries(DETAIL_FIELDS.filter((k) => found[k]).map((k) => [k, found[k]]));
}

/** Form values -> what the data layer takes. */
export const toDetails = (v) => ({
  address: v.address.trim(),
  pincode: v.pincode,
  guardianRelation: v.guardianRelation,
  guardianName: v.guardianName.trim(),
  dob: toISODate(parseDMY(v.dob)),
  aadhaar: v.aadhaar,
  pan: v.pan.trim().toUpperCase(),
  altMobile: v.altMobile,
  nomineeName: v.nomineeName.trim(),
  nomineeRelation: v.nomineeRelation,
  nomineeDob: toISODate(parseDMY(v.nomineeDob)),
  rtoCode: cleanRto(v.rtoCode),
});

const digits = (text, n) => String(text).replace(/\D/g, "").slice(0, n);

/**
 * The customer fields. idPrefix + field name is each control's id (for focusing the first error).
 * required: true at retail; false in Edit customer (everything optional there).
 */
export function CustomerDetailsFields({ values, set, errors, idPrefix, required = true, showAddress = true }) {
  const req = required ? { required: true } : { optional: true };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {showAddress && (
        <FormField label="Address" {...req} error={errors.address} id={`${idPrefix}address`} className="sm:col-span-2">
          <Textarea value={values.address} onChange={(e) => set("address")(e.target.value)} rows={2} maxLength={300} autoComplete="street-address" />
        </FormField>
      )}
      <FormField label="Pincode" {...req} error={errors.pincode} id={`${idPrefix}pincode`}>
        <Input value={values.pincode} onChange={(e) => set("pincode")(digits(e.target.value, 6))} inputMode="numeric" autoComplete="postal-code" maxLength={10} />
      </FormField>
      <FormField label="Date of birth" {...req} hint="DD/MM/YYYY" error={errors.dob} id={`${idPrefix}dob`}>
        <DateInput value={values.dob} onChange={set("dob")} />
      </FormField>
      <FormField label="Relation" {...req} error={errors.guardianRelation} id={`${idPrefix}guardianRelation`}>
        <SimpleSelect
          value={values.guardianRelation}
          onValueChange={set("guardianRelation")}
          options={GUARDIAN_RELATIONS.map((r) => ({ value: r, label: GUARDIAN_LABELS[r] }))}
          placeholder="S/O, D/O, W/O or C/O"
        />
      </FormField>
      <FormField label="Father's, husband's or guardian's name" {...req} error={errors.guardianName} id={`${idPrefix}guardianName`}>
        <Input value={values.guardianName} onChange={(e) => set("guardianName")(e.target.value)} maxLength={120} autoComplete="off" />
      </FormField>
      <FormField label="Aadhaar no." {...req} hint="12 digits" error={errors.aadhaar} id={`${idPrefix}aadhaar`}>
        <Input
          value={formatAadhaar(values.aadhaar)}
          onChange={(e) => set("aadhaar")(aadhaarDigits(e.target.value))}
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
          className="font-mono tracking-wide"
        />
      </FormField>
      <FormField label="PAN" optional hint="Like ABCDE1234F" error={errors.pan} id={`${idPrefix}pan`}>
        <Input
          value={values.pan}
          onChange={(e) => set("pan")(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
          autoComplete="off"
          maxLength={14}
          className="font-mono uppercase tracking-wide"
        />
      </FormField>
      <FormField label="Secondary mobile" optional error={errors.altMobile} id={`${idPrefix}altMobile`} className="sm:col-span-2">
        <MobileInput value={values.altMobile} onChange={(e) => set("altMobile")(e.target.value)} autoComplete="off" />
      </FormField>
    </div>
  );
}

/** Nominee (for the insurance) and the RTO office code. Always required. */
export function NomineeFields({ values, set, errors, idPrefix }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Nominee name" required error={errors.nomineeName} id={`${idPrefix}nomineeName`} className="sm:col-span-2">
        <Input value={values.nomineeName} onChange={(e) => set("nomineeName")(e.target.value)} maxLength={120} autoComplete="off" />
      </FormField>
      <FormField label="Relation to customer" required error={errors.nomineeRelation} id={`${idPrefix}nomineeRelation`}>
        <SimpleSelect value={values.nomineeRelation} onValueChange={set("nomineeRelation")} options={NOMINEE_RELATIONS} placeholder="Choose relation" />
      </FormField>
      <FormField label="Nominee's date of birth" required hint="DD/MM/YYYY" error={errors.nomineeDob} id={`${idPrefix}nomineeDob`}>
        <DateInput value={values.nomineeDob} onChange={set("nomineeDob")} />
      </FormField>
      <FormField label="RTO office code" required hint="Like TN25. The registration number will start with it." error={errors.rtoCode} id={`${idPrefix}rtoCode`}>
        <Input
          value={values.rtoCode}
          onChange={(e) => set("rtoCode")(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))}
          autoComplete="off"
          maxLength={8}
          className="font-mono uppercase tracking-wide"
        />
      </FormField>
    </div>
  );
}

/** Both sections with headings, as used in the retail and sale-details dialogs. */
export function SaleDetailsSections({ values, set, errors, idPrefix }) {
  return (
    <>
      <section aria-labelledby={`${idPrefix}customer-heading`} className="flex flex-col gap-3">
        <Heading level={3} id={`${idPrefix}customer-heading`}>Customer details</Heading>
        <CustomerDetailsFields values={values} set={set} errors={errors} idPrefix={idPrefix} />
      </section>
      <section aria-labelledby={`${idPrefix}nominee-heading`} className="flex flex-col gap-3">
        <Heading level={3} id={`${idPrefix}nominee-heading`}>Nominee and RTO</Heading>
        <NomineeFields values={values} set={set} errors={errors} idPrefix={idPrefix} />
      </section>
    </>
  );
}

/** The RTO code this person used on their latest sale, to pre-fill the next one. */
export const lastRtoCode = (sales = []) =>
  [...sales].filter((s) => s.rtoCode).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))[0]?.rtoCode ?? "";

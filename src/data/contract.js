// The data contract: every function the screens may call, whichever backend serves it.
// Today the only provider is ./supabase. A future ./http provider (our own REST API) or
// ./local provider (offline database) must implement exactly these functions with the
// same inputs, outputs and errors. Screens import `data` from "@/data", never a provider.
//
// Conventions
//   * Objects use camelCase field names (dealerId, createdAt). Providers convert.
//   * Dates are "YYYY-MM-DD" strings; timestamps are ISO strings.
//   * Every failure is thrown as a DataError (./errors.js) with a message fit to show the user.

/**
 * @typedef {"master" | "admin" | "sale" | "service" | "backoffice" | "executive"} Role   executive: version 1 only, always disabled
 *
 * @typedef {Object} Profile
 * @property {string} id
 * @property {string|null} dealerId     null for Master
 * @property {Role} role
 * @property {string} fullName
 * @property {string|null} email
 * @property {string|null} mobile
 * @property {boolean} active
 *
 * @typedef {Object} Dealer
 * @property {string} id
 * @property {string} name
 * @property {string|null} city
 * @property {string} subscriptionStart
 * @property {string} subscriptionEnd
 * @property {boolean} isTrial
 * @property {boolean} suspended
 *
 * @typedef {"trial"|"active"|"expiring"|"grace"|"suspended"} SubscriptionStatus
 *
 * @typedef {Object} Me
 * @property {Profile|null} profile            null if the login has no DealerDesk profile
 * @property {Dealer|null} dealer              null for Master, or when access is blocked
 * @property {SubscriptionStatus|null} subscription
 *
 * @typedef {Object} DealerRecord          a dealer as Master sees it
 * @property {string} id
 * @property {string} name
 * @property {string|null} city
 * @property {string|null} phone
 * @property {string|null} email
 * @property {boolean} isTrial
 * @property {string} subscriptionStart
 * @property {string} subscriptionEnd
 * @property {number} serviceReminderDays
 * @property {boolean} suspended
 * @property {string|null} notes
 * @property {SubscriptionStatus} status
 * @property {Role[]} [activeRoles]         roles that have an active login (list only)
 * @property {number} version               pass back to update() to detect clashing edits
 *
 * @typedef {Object} DealerInput           any of the editable DealerRecord fields
 *
 * @typedef {Object} NewUser
 * @property {string} [dealerId]            Master only: the dealer to add an Admin to
 * @property {"sale"|"service"|"backoffice"} [role]   Admin only: which login to add
 * @property {string} fullName
 * @property {string} email
 * @property {string} password              at least 8 characters
 * @property {string} [mobile]
 *
 * @typedef {Object} SaleDetails          taken at retail; all required except pan and altMobile
 * @property {string} address
 * @property {string} pincode             6 digits
 * @property {"S/O"|"D/O"|"W/O"|"C/O"} guardianRelation
 * @property {string} guardianName
 * @property {string} dob                 "YYYY-MM-DD", 18 or older
 * @property {string} aadhaar             12 digits, checksum checked
 * @property {string} [pan]               ABCDE1234F
 * @property {string} [altMobile]         10 digits, not the main mobile
 * @property {string} nomineeName
 * @property {string} nomineeRelation     Spouse, Father, Mother, Son, Daughter, Brother, Sister or Other
 * @property {string} nomineeDob          "YYYY-MM-DD"
 * @property {string} rtoCode             RTO office code, like TN25
 *
 * @typedef {Object} SaleAmounts          whole rupees; onRoadPrice is worked out by the backend
 * @property {number} exShowroom
 * @property {number} insuranceAmount
 * @property {number} registrationAmount
 * @property {number} accessoriesAmount
 * @property {number} discountAmount
 * @property {number} exchangeAmount
 * @property {number} [downPayment]         finance only; with financeAmount it makes up on-road less exchange
 * @property {number} [financeAmount]
 *
 * @typedef {Object} Payment
 * @property {string} id
 * @property {string} bookingId
 * @property {"receipt"|"refund"|"kept"} kind   kept: part of an advance the dealer keeps, no number or method
 * @property {number|null} number            per dealer, receipts and refunds separately
 * @property {boolean} manual                typed from a paper receipt; the app's own numbers are another series
 * @property {"customer"|"financier"} party
 * @property {number} amount
 * @property {"cash"|"upi"|"card"|"bank_transfer"|"cheque"|null} method
 * @property {string} paidOn
 * @property {string|null} note
 * @property {Role} createdByRole
 * @property {string|null} cancelledAt       never edited or deleted, only cancelled
 * @property {string|null} cancelReason
 *
 * @typedef {Object} Balance               one booking and its sale
 * @property {string} bookingId
 * @property {string|null} retailId
 * @property {number|null} onRoadPrice       null: no price yet, or amounts not recorded
 * @property {number} customerReceived
 * @property {number} customerDue            also financierDue
 * @property {number} customerRefund         to be paid back; also financierRefund
 *
 * @typedef {Object} Part
 * @property {string} id
 * @property {string} partNo                 capitals, unique per dealer
 * @property {string} name
 * @property {string} category               see src/domain/parts.js
 * @property {string[]} modelIds             models it fits; empty means all
 * @property {"piece"|"set"|"litre"} unit
 * @property {string|null} location
 * @property {number|null} reorderLevel      null: no low stock alert
 * @property {number} price                  whole rupees
 * @property {number} stock                  changes only through receipts, adjustments, sales and job cards
 * @property {boolean} hidden
 * @property {number} version
 *
 * @typedef {Object} PartBill
 * @property {string} id
 * @property {number} number
 * @property {string|null} customerName      null: walk-in customer
 * @property {string|null} customerMobile
 * @property {string} soldOn
 * @property {"cash"|"upi"|"card"} method
 * @property {number} total                  whole rupees, as sold
 * @property {number} returnedTotal          given back so far
 * @property {boolean} fullyReturned
 * @property {{partId, partNo, name, unit, quantity, price, amount, returned}[]} lines
 * @property {{id, returnedOn, reason, method, total, lines}[]} returns
 *
 * @typedef {Object} JobCard              one visit of a bike to the workshop
 * @property {string} id
 * @property {number} number                 shown as JC-12
 * @property {string|null} vehicleId         sold here; else bikeId, an outside bike
 * @property {string|null} registrationNo    null: not registered yet
 * @property {string} chassisNo              also modelName, colour, customerName, customerMobile as at check-in
 * @property {string|null} soldOn
 * @property {number} kmReading
 * @property {"free"|"paid"|"repair"|"accident"|"warranty"} jobType
 * @property {string[]} complaints
 * @property {string} promisedAt             a time, not only a date
 * @property {"open"|"in_progress"|"ready"|"delivered"|"cancelled"} status
 * @property {{id, text}[]} work
 * @property {{partId, partNo, name, unit, quantity, price, underWarranty, amount}[]} parts   price of the day it was added
 * @property {string|null} serviceId         the scheduled service it closes at delivery; also serviceName
 * @property {number|null} billNo            also labour, partsTotal, total, method (null for a bill of zero), deliveredOn
 * @property {number} version
 *
 * @typedef {Object} Login                one of the dealership's logins
 * @property {string} id
 * @property {Role} role
 * @property {string} fullName
 * @property {string|null} email
 * @property {string|null} mobile
 * @property {boolean} active
 *
 * @typedef {Object} ServiceStep          one row of a model's service schedule
 * @property {string} name
 * @property {number} dueAfterDays          days after retail
 * @property {number|null} dueAfterKm
 * @property {"free"|"paid"} serviceType
 *
 * @typedef {Object} Customer             seen by Admin, Sale and Backoffice
 * @property {string} id
 * @property {string} name
 * @property {string} mobile                10 digits, unique per dealer
 * @property {string|null} address
 * @property {string|null} notes
 * @property {number} version
 *
 * @typedef {Object} Enquiry
 * @property {string} id
 * @property {string} customerId
 * @property {string} customerName
 * @property {string} customerMobile
 * @property {string|null} staffNameId      who handles it, from the staff names
 * @property {string} staffName
 * @property {string} modelId
 * @property {string} modelName             "Honda Activa 6G"
 * @property {string|null} variantId
 * @property {string} variantName
 * @property {string|null} colour
 * @property {"walk_in"|"phone"|"referral"|"other"} source
 * @property {"open"|"booked"|"lost"|"cancelled"|"retailed"} status
 * @property {string|null} lostReason
 * @property {string|null} nextFollowUpOn   "YYYY-MM-DD", open enquiries only
 *
 * @typedef {Object} Partner              a vendor (supplies bikes) or financier (funds customers)
 * @property {string} id
 * @property {string} name
 * @property {string|null} contactPerson
 * @property {string|null} mobile
 * @property {string|null} city
 * @property {string|null} [gstin]          vendors only
 * @property {string|null} notes
 * @property {boolean} hidden
 * @property {number} version
 *
 * @typedef {Object} PartnerList
 * @property {() => Promise<Partner[]>} list                                   hidden ones included
 * @property {(dealerId: string, input: Object) => Promise<Partner>} create     Admin; vendors also Sale and Backoffice
 * @property {(id: string, version: number, input: Object) => Promise<Partner>} update
 * @property {(id: string, version: number) => Promise<Partner>} hide
 * @property {(id: string, version: number) => Promise<Partner>} restore
 *
 * @typedef {Object} Vehicle
 * @property {string} id
 * @property {string} chassisNo
 * @property {string} engineNo
 * @property {string} colour
 * @property {string} receivedOn
 * @property {"in_stock"|"blocked"|"retailed"|"returned_to_vendor"} status
 * @property {string|null} returnedOn
 * @property {string|null} returnReason
 * @property {string} vendorId
 * @property {string} vendorName
 * @property {string} variantId
 * @property {string} variantName
 * @property {string} modelName
 * @property {string} manufacturerName
 * @property {number} version
 *
 * @typedef {Object} Session
 * @property {{ id: string, email: string }} user
 */

/**
 * @typedef {Object} DataProvider
 * @property {boolean} configured                         false if the backend settings are missing
 * @property {Object} auth
 * @property {(creds: {email: string, password: string}) => Promise<Session>} auth.signIn
 * @property {() => Promise<void>} auth.signOut
 * @property {() => Promise<Session|null>} auth.getSession
 * @property {(cb: (session: Session|null) => void) => (() => void)} auth.onAuthChange   returns unsubscribe
 * @property {(p: {currentPassword: string, newPassword: string}) => Promise<void>} auth.changePassword
 * @property {Object} me
 * @property {(userId: string) => Promise<Me>} me.get
 * @property {Object} dealers
 * @property {(months: 1|3|6) => Promise<Object>} dashboard.admin        Admin only; totals, never lists
 * @property {(text: string) => Promise<{customers: Object[], bikes: Object[], more: boolean}>} dashboard.search   from 6 letters or digits
 * @property {() => Promise<DealerRecord[]>} dealers.list                 Master only
 * @property {(id: string) => Promise<DealerRecord|null>} dealers.get
 * @property {(input: DealerInput) => Promise<DealerRecord>} dealers.create        Master only
 * @property {(id: string, version: number, changes: DealerInput) => Promise<DealerRecord>} dealers.update   Master only; throws code "conflict" if changed meanwhile
 *           changes.workshopParts false switches Workshop and parts off; refused while bikes are in the workshop
 * @property {(id: string) => Promise<void>} dealers.recordMasterVisit   Master only; logged, hidden from the dealer
 * @property {Object} users
 * @property {(dealerId: string) => Promise<Profile[]>} users.listForDealer
 * @property {(user: NewUser) => Promise<{id: string}>} users.create
 * @property {() => Promise<Login[]>} users.list                      Admin only
 * @property {(id: string, active: boolean) => Promise<void>} users.setActive
 * @property {(userId: string, password: string) => Promise<void>} users.resetPassword   Admin: their other logins; Master: dealer admins
 * @property {Object} catalogue                                     reads: everyone; writes: Admin and Backoffice
 * @property {() => Promise<Object[]>} catalogue.tree             manufacturers → models (services, variants)
 * @property {Function} catalogue.createManufacturer   (dealerId, name)
 * @property {Function} catalogue.renameManufacturer   (id, version, name)
 * @property {Function} catalogue.hideManufacturer     (id, version)
 * @property {Function} catalogue.createModel          ({ manufacturerId, name, services: ServiceStep[] })
 * @property {Function} catalogue.renameModel          (id, version, name)
 * @property {Function} catalogue.setModelServices     (modelId, services: ServiceStep[])
 * @property {Function} catalogue.hideModel            (id, version)
 * @property {Function} catalogue.createVariant        (dealerId, { modelId, name })
 * @property {Function} catalogue.renameVariant        (id, version, name)
 * @property {Function} catalogue.hideVariant          (id, version)
 * @property {Object} customers
 * @property {() => Promise<Customer[]>} customers.list                      all of the dealership's
 * @property {(id: string, version: number, c: {name, mobile, address, notes, pincode?, guardianRelation?, guardianName?, dob?, aadhaar?, pan?, altMobile?}) => Promise<void>} customers.update
 * @property {PartnerList} vendors
 * @property {PartnerList} financiers
 * @property {PartnerList} staffNames         { name } only: people without logins; writes: Admin only
 * @property {Object} vehicles
 * @property {() => Promise<Vehicle[]>} vehicles.list
 * @property {(d: {dealerId: string, vendorId: string, receivedOn: string, items: Object[]}) => Promise<void>} vehicles.receive   Admin, Sale and Backoffice; all or nothing
 * @property {(id: string, version: number, changes: Object) => Promise<void>} vehicles.update     Admin only, in stock only
 * @property {(id: string, returnedOn: string, reason: string) => Promise<void>} vehicles.returnToVendor   Admin only, in stock only
 * @property {(id: string, reason: string) => Promise<void>} vehicles.remove   Admin only, in stock only
 * @property {Object} enquiries
 * @property {() => Promise<Enquiry[]>} enquiries.list                       all of the dealership's
 * @property {(enquiryId: string) => Promise<Object[]>} enquiries.followUps   newest first
 * @property {(mobile: string) => Promise<{status: "new"|"found", customerId?: string}>} enquiries.checkMobile
 * @property {(e: Object) => Promise<string>} enquiries.create                new or existing customer + enquiry, all or nothing
 * @property {(id: string, version: number, e: {modelId, variantId, colour, source, staffNameId}) => Promise<void>} enquiries.update   open ones only
 * @property {Object} bookings
 * @property {() => Promise<Object[]>} bookings.list                        all of the dealership's
 * @property {(b: {enquiryId, variantId, colour, expectedDeliveryOn?, vehicleId?, staffNameId?}) => Promise<string>} bookings.create   closes the enquiry as booked
 * @property {(bookingId: string, vehicleId: string) => Promise<void>} bookings.block
 * @property {(bookingId: string, reason: string) => Promise<void>} bookings.release   vehicle back to stock
 * @property {(bookingId: string, reason: string) => Promise<void>} bookings.cancel    any blocked vehicle back to stock
 * @property {(id: string, version: number, date: string|null) => Promise<void>} bookings.setExpectedDelivery
 * @property {(id: string, version: number, staffNameId: string|null) => Promise<void>} bookings.setStaffName   who handled it
 * @property {Object} retails
 * @property {() => Promise<Object[]>} retails.list                         all of the dealership's; returned included
 * @property {(retailId: string) => Promise<Object[]>} retails.services     service schedule with status
 * @property {(bookingId: string, r: {invoiceNo, retailDate, paymentMethod: "cash"|"finance", financierId?, details: SaleDetails, amounts: SaleAmounts}) => Promise<string>} retails.record
 * @property {(retailId: string, details: SaleDetails) => Promise<void>} retails.saveDetails   active sale; Admin, Sale and Backoffice
 * @property {(retailId: string, amounts: SaleAmounts, reason?: string) => Promise<void>} retails.saveAmounts   Backoffice and Admin; a reason unless they were missing
 * @property {(retailId: string, i: {insurer, policyNo, insuranceStart}) => Promise<void>} retails.saveInsurance
 * @property {(retailId: string, registrationNo: string) => Promise<void>} retails.saveRegistration   after insurance
 * @property {(retailId: string, returnedOn: string, reason: string) => Promise<void>} retails.returnFromCustomer   Admin only
 * @property {Object} services
 * @property {() => Promise<Object[]>} services.list                        the shared call list: Admin, Service and Backoffice; with status, last call and job card
 * @property {(vehicleId: string) => Promise<Object[]>} services.openForBike   its open scheduled services, by due date
 * @property {(of: {vehicleId?, customerId?}) => Promise<Object[]>} services.history   events: kind "sold"|"returned"|"job"|"call"; no parts and total for Sale
 * @property {(serviceId: string) => Promise<Object[]>} services.followUps   call log, newest first
 * @property {(serviceId: string, f: {note, outcome: "follow_up"|"done"|"skipped", nextFollowUpOn?, doneOn?, kmReading?, skipReason?}) => Promise<string>} services.logFollowUp
 * @property {(dealerId: string) => Promise<number>} services.reminderDays   days before due that a service becomes Due
 * @property {(days: number) => Promise<void>} services.setReminderDays    Admin only, 0 to 60
 * @property {Object} payments                                      reads: Admin, Sale and Backoffice
 * @property {(bookingId: string) => Promise<Payment[]>} payments.forBooking
 * @property {(bookingId: string) => Promise<Balance>} payments.balance
 * @property {() => Promise<Balance[]>} payments.open                 with something due or to be paid back
 * @property {(q: {from?: string, to?: string}) => Promise<Payment[]>} payments.list   by payment date, newest first
 * @property {(bookingId: string, p: {party, amount, method, paidOn, note?, receiptNo?}) => Promise<string>} payments.record   Sale: booking advances only
 * @property {(bookingId: string, r: {party, amount, method, paidOn, keptAmount?, keptReason?}) => Promise<void>} payments.refund   Backoffice and Admin
 * @property {(paymentId: string, reason: string) => Promise<void>} payments.cancel   Backoffice and Admin
 * @property {(dealerId: string) => Promise<boolean>} payments.manualNumbers   receipt numbers are typed by hand
 * @property {(on: boolean) => Promise<void>} payments.setManualNumbers       Admin
 * @property {() => Promise<{firstNo, lastNo, missing, afterOn, beforeOn}[]>} payments.missingNumbers
 * @property {Object} parts
 * @property {() => Promise<Part[]>} parts.list                       hidden ones too, by name
 * @property {(partId: string) => Promise<Object[]>} parts.history    stock movements, newest first
 * @property {(part: Object, opening?: number) => Promise<string>} parts.create   Service without opening stock
 * @property {(id: string, version: number, part: Object) => Promise<void>} parts.update   Backoffice and Admin
 * @property {(id: string, hidden: boolean) => Promise<void>} parts.setHidden
 * @property {(r: {vendorId, invoiceNo, receivedOn, lines: {partId, quantity}[], prices?: {partId, oldPrice, price}[]}) => Promise<string>} parts.receive   prices: only those that change
 * @property {(id: string, oldPrice: number, price: number) => Promise<void>} parts.setPrice   Admin, Service and Backoffice
 * @property {(q: {from?: string, to?: string}) => Promise<Object[]>} parts.receipts   by date received, newest first
 * @property {(id: string) => Promise<Object>} parts.receipt           one receipt
 * @property {(id: string, reason: string) => Promise<void>} parts.cancelReceipt   Admin
 * @property {(id: string, a: {kind, quantity, note?}) => Promise<void>} parts.adjust   Admin; kind "count" takes the counted stock
 * @property {() => Promise<{partId, vendorId}[]>} parts.lastVendors
 * @property {Object} partBills               counter sales of parts; only the name and mobile of the customer
 * @property {(q: {from?: string, to?: string}) => Promise<PartBill[]>} partBills.list   by date of sale, newest first
 * @property {(id: string) => Promise<PartBill|null>} partBills.get
 * @property {(q: {from?: string, to?: string}) => Promise<{method, total}[]>} partBills.returns   money given back, by date of return
 * @property {(mobile: string) => Promise<string|null>} partBills.customerName      Service and Admin
 * @property {(s: {lines: {partId, quantity}[], total, method, soldOn, mobile?, name?, billNo?}) => Promise<string>} partBills.sell
 * @property {(id: string, r: {lines: {partId, quantity}[], method, reason}) => Promise<string>} partBills.takeBack
 * @property {(dealerId: string) => Promise<boolean>} partBills.manualNumbers       bill numbers are typed by hand
 * @property {(on: boolean) => Promise<void>} partBills.setManualNumbers           Admin
 * @property {() => Promise<{firstNo, lastNo, missing, afterOn, beforeOn}[]>} partBills.missingNumbers
 * @property {Object} jobCards                the workshop; writes: Service and Admin
 * @property {() => Promise<JobCard[]>} jobCards.active              bikes in the workshop, first promised on top
 * @property {(q: {status: "delivered"|"cancelled", from?, to?}) => Promise<JobCard[]>} jobCards.closed
 * @property {(id: string) => Promise<JobCard|null>} jobCards.get
 * @property {(card: JobCard) => Promise<Object[]>} jobCards.visits   earlier delivered job cards of the same bike
 * @property {(text: string) => Promise<Object[]>} jobCards.findBikes   by registration, chassis or mobile; at most 10
 * @property {(j: {bike, mobile, name?, km, type, complaints: string[], promisedAt: Date, serviceId?}) => Promise<string>} jobCards.open   bike: {vehicleId}, {bikeId} or a new outside bike
 * @property {(id, version, j: {km, type, complaints, promisedAt, serviceId?}) => Promise<void>} jobCards.update
 * @property {(id, p: {partId, quantity, underWarranty}) => Promise<void>} jobCards.setPart   the whole quantity; 0 takes it off
 * @property {(id, status: "in_progress"|"ready") => Promise<void>} jobCards.move
 * @property {(id, b: {labour, total, method?, billNo?}) => Promise<void>} jobCards.deliver
 * @property {(id, reason: string) => Promise<void>} jobCards.cancel   also setNotes(id, notes), addWork(id, text), removeWork(id, workId)
 * @property {(id, reason: string) => Promise<void>} jobCards.reopen   Admin
 * @property {Object} activity
 * @property {(q: {from?: string, to?: string, dealerId?: string, before?: number}) => Promise<{entries: Object[], hasMore: boolean}>} activity.list
 *           newest first, 200 at a time; admin: own dealership without Master visits; Master: all dealers
 * @property {Object} notifications
 * @property {() => Promise<Object[]>} notifications.list                   mine, newest 50
 * @property {(ids: string[]) => Promise<void>} notifications.markRead
 * @property {() => Promise<number>} notifications.makeReminders          today's reminders; once a day per person
 * @property {(enquiryId: string, f: {note, outcome: "follow_up"|"lost", nextFollowUpOn?, lostReason?}) => Promise<string>} enquiries.logFollowUp
 */

export {};
